// NestJS
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { NestExpressApplication } from '@nestjs/platform-express';

// App
import { AppModule } from '@/app.module.js';
import { configureApp } from '@/app.setup.js';

const app = await NestFactory.create<NestExpressApplication>(AppModule);
// The frontend calls /api through Vite's dev proxy: same origin, so no CORS to configure.
configureApp(app);

const document = new DocumentBuilder()
  .setTitle('WAWA — Planificación de transporte')
  .setDescription(
    'Rutas, unidades y duties. Regla central: una unidad no puede tener dos duties solapados.',
  )
  .setVersion('1.0')
  .build();
SwaggerModule.setup('docs', app, () =>
  SwaggerModule.createDocument(app, document),
);

const port = app
  .get<ConfigService<Env, true>>(ConfigService)
  .get('PORT', { infer: true });
await app.listen(port);
console.log(
  `API en http://localhost:${port}/api · Swagger en http://localhost:${port}/docs`,
);
