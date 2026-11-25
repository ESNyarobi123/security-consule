import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import {
  assertStrongJwtSecret,
  HttpExceptionFilter,
  ResponseInterceptor,
  resolveCorsOrigin,
  swaggerEnabled,
} from '@pssms/shared';
import { AppModule } from './app.module';

async function bootstrap() {
  // Fail fast rather than boot with a missing/default (forgeable) token secret.
  assertStrongJwtSecret();
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ logger: true }),
  );

  app.setGlobalPrefix('api/v1');
  app.enableCors({
    // Review 2026-11-25 (HIGH): allowlist instead of reflecting any origin.
    origin: resolveCorsOrigin(),
    credentials: true,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type', 'Accept', 'X-Request-Id'],
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalInterceptors(new ResponseInterceptor());
  app.useGlobalFilters(new HttpExceptionFilter());

  const swaggerConfig = new DocumentBuilder()
    .setTitle('PSSMS Reporting Service')
    .setDescription(
      'Executive analytics, KPI exports, and scheduled refresh — Phase 7c. Auth via Bearer JWT (login on core-api).',
    )
    .setVersion('0.1.0')
    .addBearerAuth()
    .addTag('Health')
    .addTag('Reporting')
    .addTag('Internal')
    .build();

  // Review 2026-11-25 (HIGH): Swagger is dev-only unless SWAGGER_ENABLED.
  if (swaggerEnabled()) {
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('docs', app, document);
  }

  const port = Number(process.env.REPORTING_SERVICE_PORT ?? 4005);
  await app.listen(port, '0.0.0.0');
  // eslint-disable-next-line no-console
  console.log(`reporting-service listening on http://localhost:${port}`);
}

void bootstrap();
