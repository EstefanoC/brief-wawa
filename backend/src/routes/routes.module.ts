import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Duty, DutySchema } from '../duties/duty.schema.js';
import { RoutesController } from './routes.controller.js';
import { RoutesService } from './routes.service.js';
import { Route, RouteSchema } from './route.schema.js';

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
