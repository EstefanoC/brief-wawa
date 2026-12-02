// NestJS
import { Test } from '@nestjs/testing';
import { getConnectionToken } from '@nestjs/mongoose';
import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';

// Libraries
import type { Connection } from 'mongoose';

// App
import { configureApp } from '@/app.setup.js';

export type TestApp = {
  app: INestApplication;
  http: ReturnType<INestApplication['getHttpServer']>;
  db: Connection;
  close: () => Promise<void>;
};

// Boots the real AppModule against its own throwaway database on the local MongoDB.
// One database per test file: Vitest runs files in parallel.
// `fresh: false` boots another instance on the same database without wiping it: a second server
// with its own connection pool, to test the rules across instances.
export async function createTestApp(
  database: string,
  { fresh = true }: { fresh?: boolean } = {},
): Promise<TestApp> {
  // Read when AppModule's ConfigModule loads, so set it before importing the module.
  process.env.MONGODB_URI = `mongodb://localhost:27017/${database}`;
  const { AppModule } = await import('@/app.module.js');

  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({
    logger: false,
  });
  configureApp(app);
  await app.init();

  const db = app.get<Connection>(getConnectionToken());
  if (fresh) {
    await db.dropDatabase();
    // Recreate the indexes the app relies on (e.g. the unique unit code).
    await Promise.all(
      Object.values(db.models).map((model) => model.syncIndexes()),
    );
  }

  return {
    app,
    http: app.getHttpServer(),
    db,
    close: async () => {
      if (fresh) await db.dropDatabase();
      await app.close();
    },
  };
}
