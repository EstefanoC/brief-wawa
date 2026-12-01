// NestJS
import { InjectModel } from '@nestjs/mongoose';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

// Libraries
import type { Model, Types } from 'mongoose';

// Common
import { atVersion, changedConflict } from '@common/versioning.js';

// Duties
import { Duty } from '@duties/duty.schema.js';

// Units
import { Unit } from '@units/unit.schema.js';

type UnitRecord = {
  _id: Types.ObjectId;
  code: string;
  name?: string;
  version?: number;
};

// Only what the API returns: never the unit's busy windows.
const PUBLIC_FIELDS = { code: 1, name: 1, version: 1 } as const;

@Injectable()
export class UnitsService {
  constructor(
    @InjectModel(Unit.name) private readonly unitModel: Model<Unit>,
    @InjectModel(Duty.name) private readonly dutyModel: Model<Duty>,
  ) {}

  async findAll(): Promise<UnitResponse[]> {
    const units = await this.unitModel
      .find({}, PUBLIC_FIELDS)
      .sort({ code: 1 })
      .lean<UnitRecord[]>();
    return units.map(toUnitResponse);
  }

  // A duplicate code is a 409, answered by DuplicateKeyFilter from the unique index.
  async create(input: CreateUnitInput): Promise<UnitResponse> {
    const unit = await this.unitModel.create(input);
    return toUnitResponse(unit);
  }

  // Replaces code and name at the loaded version (see versioning.ts); never touches `busy`.
  // A code used by another unit is a 409 from the unique index (DuplicateKeyFilter).
  async update(id: string, input: UpdateUnitInput): Promise<UnitResponse> {
    const { version, code, name } = input;
    const unit = await this.unitModel
      .findOneAndUpdate(
        { _id: id, deleting: { $ne: true }, version: atVersion(version) },
        {
          $set: { code, ...(name ? { name } : {}) },
          ...(name ? {} : { $unset: { name: 1 } }),
          $inc: { version: 1 },
        },
        {
          returnDocument: 'after',
          runValidators: true,
          projection: PUBLIC_FIELDS,
        },
      )
      .lean<UnitRecord>();
    if (unit) return toUnitResponse(unit);

    if (await this.unitModel.exists({ _id: id })) {
      throw changedConflict('UNIT_CHANGED', 'esta unidad');
    }
    notFound();
  }

  // Without cascade: one atomic delete if `busy` is empty. Duties reserve their window before being
  // saved, so empty means no duty, not even one being assigned now. Otherwise a 409 with the count
  // and a warning for the user. With cascade (user confirmed): the unit and its duties go.
  async remove(id: string, cascade: boolean): Promise<void> {
    if (cascade) return this.removeWithDuties(id);

    const deleted = await this.unitModel.findOneAndDelete({
      _id: id,
      busy: { $size: 0 },
    });
    if (deleted) return;

    const unit = await this.unitModel
      .findById(id, { code: 1 })
      .lean<{ code: string }>();
    if (!unit) notFound();
    const duties = await this.dutyModel.countDocuments({ unit: id });
    const one = duties === 1;
    throw new ConflictException({
      statusCode: 409,
      error: 'Conflict',
      errorCode: 'UNIT_HAS_DUTIES',
      duties,
      message:
        `La unidad ${unit.code} tiene ${duties} ${one ? 'duty asignado' : 'duties asignados'}. ` +
        `Si la eliminas, ${one ? 'ese duty se eliminará' : 'esos duties se eliminarán'} ` +
        'y sus horarios quedarán libres',
    });
  }

  // Order that never leaves an orphan duty: mark `deleting` (no new reservations), delete duties,
  // delete the unit, delete duties again (one reserved earlier may have been saved meanwhile).
  // A duty saved later removes itself: DutiesService re-checks its unit after saving.
  private async removeWithDuties(id: string): Promise<void> {
    const marked = await this.unitModel.updateOne(
      { _id: id },
      { $set: { deleting: true } },
    );
    if (marked.matchedCount === 0) notFound();
    await this.dutyModel.deleteMany({ unit: id });
    await this.unitModel.deleteOne({ _id: id });
    await this.dutyModel.deleteMany({ unit: id });
  }
}

export function toUnitResponse(unit: UnitRecord): UnitResponse {
  return {
    id: unit._id.toString(),
    code: unit.code,
    ...(unit.name ? { name: unit.name } : {}),
    version: unit.version ?? 0,
  };
}

function notFound(): never {
  throw new NotFoundException('Unidad no encontrada');
}
