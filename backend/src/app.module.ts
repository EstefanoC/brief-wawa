import './common/validation.js'; // sets Zod's Spanish messages before any schema runs
import { Module, StandardSchemaValidationPipe } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { MongooseModule } from '@nestjs/mongoose';
import { DuplicateKeyFilter } from './common/duplicate-key.filter.js';
import { envSchema } from './config.js';
import { DutiesModule } from './duties/duties.module.js';
import { RoutesModule } from './routes/routes.module.js';
import { UnitsModule } from './units/units.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validationSchema: envSchema }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        uri: config.get('MONGODB_URI', { infer: true }),
        serverSelectionTimeoutMS: 5_000,
        // Each model waits for its collection and indexes (e.g. the unique unit code) before use.
        waitForModelInit: true,
      }),
    }),
    RoutesModule,
    UnitsModule,
    DutiesModule,
  ],
  providers: [
    // As providers, not in main.ts, so tests that boot AppModule get them too.
    { provide: APP_PIPE, useClass: StandardSchemaValidationPipe },
    { provide: APP_FILTER, useClass: DuplicateKeyFilter },
  ],
})
export class AppModule {}
