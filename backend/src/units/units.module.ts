// NestJS
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

// Duties
import { Duty, DutySchema } from '@duties/duty.schema.js';

// Units
import { UnitsService } from '@units/units.service.js';
import { Unit, UnitSchema } from '@units/unit.schema.js';
import { UnitsController } from '@units/units.controller.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Unit.name, schema: UnitSchema },
      // Read to count a unit's duties, and deleted with the unit when the user confirms.
      { name: Duty.name, schema: DutySchema },
    ]),
  ],
  controllers: [UnitsController],
  providers: [UnitsService],
})
export class UnitsModule {}
