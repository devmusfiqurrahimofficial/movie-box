import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import type { Env } from './config/env';

/** HTTP-level middleware shared by main.ts and tests. */
export function setupApp(app: NestExpressApplication): void {
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  // Hop count, not `true`: trusting every X-Forwarded-For would let clients spoof their IP past the login throttle.
  app.set('trust proxy', config.get('TRUST_PROXY', { infer: true }));
  app.use(helmet());
  app.use(cookieParser());
  app.useBodyParser('json', { limit: '1mb' }); // room for bulk import (500 items)
  app.enableCors({
    origin: config.get('CLIENT_URL', { infer: true }),
    credentials: true, // auth cookies
  });
  app.enableShutdownHooks();
}
