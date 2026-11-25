import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import { AuthUser } from '../types/auth-user';

/** Constant-time compare that also hides length differences. */
function tokenMatches(presented: string, expected: string): boolean {
  const a = Buffer.from(presented);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

@Injectable()
export class ServiceTokenGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{
      headers: { authorization?: string };
      serviceUser?: AuthUser;
    }>();
    const auth = request.headers.authorization ?? '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';

    // Review 2026-11-25 (HIGH): there used to be a hardcoded fallback
    // ('dev_integration_token'), so an unconfigured deployment accepted a
    // publicly known secret on the internal/invoice/ANPR surface. Now an
    // unset token closes the surface entirely, and comparison is constant-time.
    const expected = process.env.INTEGRATION_SERVICE_TOKEN;
    if (!expected || expected.length < 16 || !token) {
      throw new UnauthorizedException('Invalid service token');
    }
    if (!tokenMatches(token, expected)) {
      throw new UnauthorizedException('Invalid service token');
    }

    request.serviceUser = {
      id: '00000000-0000-0000-0000-000000000001',
      email: 'integration@system.pssms',
      organizationId: '',
      fullName: 'Integration System',
      roles: ['SYSTEM'],
      permissions: [],
      allowedBranchIds: [],
      allowedSiteIds: [],
    };
    return true;
  }
}
