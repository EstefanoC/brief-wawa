import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Route, RouteSchema } from '../routes/route.schema.js';
import { Unit, UnitSchema } from '../units/unit.schema.js';
import { DutiesController } from './duties.controller.js';
import { DutiesService } from './duties.service.js';
import { Duty, DutySchema } from './duty.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Duty.name, schema: DutySchema },
      // The unit's busy windows are where the overlap rule is enforced.
      { name: Unit.name, schema: UnitSchema },
      { name: Route.name, schema: RouteSchema },
    ]),
  ],
  controllers: [DutiesController],
  providers: [DutiesService],
})
export class DutiesModule {}
