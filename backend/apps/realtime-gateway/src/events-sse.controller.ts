import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Controller, Get, Logger, Query, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import * as jwt from 'jsonwebtoken';
import type { FastifyReply, FastifyRequest } from 'fastify';

interface RealtimeEvent {
  type: string;
  organizationId: string;
  payload: Record<string, unknown>;
  at: string;
}

const subscribers = new Map<string, Set<(event: RealtimeEvent) => void>>();

export function publishRealtimeEvent(event: RealtimeEvent) {
  const key = event.organizationId;
  const subs = subscribers.get(key);
  if (!subs) return;
  for (const fn of subs) fn(event);
}

type StreamJwtPayload = {
  sub?: string;
  organizationId?: string;
  typ?: string;
};

/**
 * SSE endpoints cannot send an Authorization header from EventSource, so the
 * token is accepted from the `token` query parameter OR the Authorization
 * header. Only locally-issued HS256 tokens are accepted (same JWT_SECRET as
 * core-api); Keycloak RS256 tokens are rejected because this gateway holds no
 * JWKS. The organizationId ALWAYS comes from the verified token — a caller can
 * never subscribe to another organization's feed by passing an arbitrary id.
 */
function verifyStreamToken(raw: string): { organizationId: string } {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new UnauthorizedException('Stream not configured');
  }
  let payload: StreamJwtPayload;
  try {
    payload = jwt.verify(raw, secret, {
      algorithms: ['HS256'],
      ignoreExpiration: false,
    }) as StreamJwtPayload;
  } catch {
    throw new UnauthorizedException('Invalid or expired token');
  }
  if (!payload?.organizationId || !payload.sub) {
    throw new UnauthorizedException('Token is not a valid access token');
  }
  return { organizationId: payload.organizationId };
}

@Injectable()
export class SseJwtGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<{
      headers?: { authorization?: string };
      query?: Record<string, unknown>;
      sseUser?: { organizationId: string };
    }>();
    const auth = req.headers?.authorization ?? '';
    const headerToken = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    const queryToken =
      typeof req.query?.token === 'string' ? (req.query.token as string) : '';
    const token = headerToken || queryToken;
    if (!token) {
      throw new UnauthorizedException('Missing stream token');
    }
    req.sseUser = verifyStreamToken(token);
    return true;
  }
}

@ApiTags('Realtime')
@ApiBearerAuth()
@Controller('events')
export class EventsSseController {
  private readonly logger = new Logger(EventsSseController.name);

  @Get('stream')
  @UseGuards(SseJwtGuard)
  @ApiOperation({
    summary:
      'SSE stream for the caller organization (field alerts, ANPR). JWT via Authorization header or ?token=',
  })
  stream(
    @Req() req: FastifyRequest & { sseUser?: { organizationId: string } },
    @Res() reply: FastifyReply,
  ) {
    // Guard verified the token; organizationId comes from it, not the client.
    const organizationId = req.sseUser?.organizationId ?? '';

    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });

    const send = (event: RealtimeEvent) => {
      reply.raw.write(`data: ${JSON.stringify(event)}\n\n`);
    };

    if (!organizationId) {
      reply.raw.write(`data: ${JSON.stringify({ error: 'organizationId required' })}\n\n`);
      return reply.raw.end();
    }

    let set = subscribers.get(organizationId);
    if (!set) {
      set = new Set();
      subscribers.set(organizationId, set);
    }
    set.add(send);
    this.logger.log(`SSE client connected org=${organizationId}`);

    reply.raw.write(
      `data: ${JSON.stringify({ type: 'connected', organizationId, at: new Date().toISOString() })}\n\n`,
    );

    reply.raw.on('close', () => {
      set?.delete(send);
      this.logger.log(`SSE client disconnected org=${organizationId}`);
    });
  }
}

@ApiTags('Health')
@Controller('health')
export class HealthController {
  @Get()
  health() {
    return { status: 'ok', service: 'realtime-gateway' };
  }
}
