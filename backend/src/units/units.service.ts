// NestJS
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';

// Libraries
import type { Model, Types } from 'mongoose';

// Units
import { Unit } from '@units/unit.schema.js';

@Injectable()
export class UnitsService {
  constructor(
    @InjectModel(Unit.name) private readonly unitModel: Model<Unit>,
  ) {}

  async findAll(): Promise<UnitResponse[]> {
    const units = await this.unitModel
      .find({}, { code: 1, name: 1 })
      .sort({ code: 1 })
      .lean<{ _id: Types.ObjectId; code: string; name?: string }[]>();
    return units.map(toUnitResponse);
  }

  /** A duplicate code is a 409, answered by DuplicateKeyFilter from the unique index. */
  async create(input: CreateUnitInput): Promise<UnitResponse> {
    const unit = await this.unitModel.create(input);
    return toUnitResponse(unit);
  }
}

export function toUnitResponse(unit: {
  _id: Types.ObjectId;
  code: string;
  name?: string;
}): UnitResponse {
  return {
    id: unit._id.toString(),
    code: unit.code,
    ...(unit.name ? { name: unit.name } : {}),
  };
}
