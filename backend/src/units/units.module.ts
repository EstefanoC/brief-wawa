// NestJS
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

// Units
import { UnitsService } from '@units/units.service.js';
import { Unit, UnitSchema } from '@units/unit.schema.js';
import { UnitsController } from '@units/units.controller.js';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Unit.name, schema: UnitSchema }]),
  ],
  controllers: [UnitsController],
  providers: [UnitsService],
})
export class UnitsModule {}
