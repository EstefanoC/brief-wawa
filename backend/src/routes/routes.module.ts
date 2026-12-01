// NestJS
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

// Duties
import { Duty, DutySchema } from '@duties/duty.schema.js';

// Routes
import { RoutesService } from '@routes/routes.service.js';
import { Route, RouteSchema } from '@routes/route.schema.js';
import { RoutesController } from '@routes/routes.controller.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Route.name, schema: RouteSchema },
      // Read only, to refuse deleting a route that still has duties.
      { name: Duty.name, schema: DutySchema },
    ]),
  ],
  controllers: [RoutesController],
  providers: [RoutesService],
})
export class RoutesModule {}
