// NestJS
import type { NestExpressApplication } from '@nestjs/platform-express';

/**
 * HTTP setup shared by main.ts and the e2e tests, so tests hit the same URLs (/api/...) the
 * frontend uses. Pipes and filters are providers in AppModule, not here.
 */
export function configureApp(app: NestExpressApplication): void {
  app.setGlobalPrefix('api');
  app.enableShutdownHooks();
  // Don't advertise the server stack ("X-Powered-By: Express").
  app.disable('x-powered-by');
}
