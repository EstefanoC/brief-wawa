// NestJS
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

// Duties
import { DutiesService } from '@duties/duties.service.js';
import { Duty, DutySchema } from '@duties/duty.schema.js';
import { DutiesController } from '@duties/duties.controller.js';

// Routes
import { Route, RouteSchema } from '@routes/route.schema.js';

// Units
import { Unit, UnitSchema } from '@units/unit.schema.js';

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
