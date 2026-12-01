// NestJS
import { InjectModel } from '@nestjs/mongoose';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

// Libraries
import type { Model, Types } from 'mongoose';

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

  /** A duplicate code is a 409, answered by DuplicateKeyFilter from the unique index. */
  async create(input: CreateUnitInput): Promise<UnitResponse> {
    const unit = await this.unitModel.create(input);
    return toUnitResponse(unit);
  }

  /**
   * Replaces code and name in ONE conditional statement: it only matches if the unit is still at
   * the version the client loaded, and bumps the version in the same write. It never touches the
   * busy windows, so duties and the overlap rule are unaffected. A code already used by another
   * unit is a 409 from the unique index (DuplicateKeyFilter).
   */
  async update(id: string, input: UpdateUnitInput): Promise<UnitResponse> {
    const { version, code, name } = input;
    const unit = await this.unitModel
      .findOneAndUpdate(
        // Units stored before `version` existed have no field: they count as version 0.
        {
          _id: id,
          deleting: { $ne: true },
          version: version === 0 ? { $in: [0, null] } : version,
        },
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
      throw new ConflictException({
        statusCode: 409,
        error: 'Conflict',
        errorCode: 'UNIT_CHANGED',
        message:
          'Otra persona modificó esta unidad mientras la editabas. Carga la versión actual y vuelve a aplicar tus cambios',
      });
    }
    notFound();
  }

  /**
   * Without `cascade`: deletes the unit only if it has no duties, in ONE atomic statement. Every
   * duty reserves its window on the unit BEFORE the duty is saved (DutiesService), so an empty
   * `busy` means no duty, not even one being assigned right now. If it has duties, nothing is
   * deleted and the 409 says how many and what deleting would do, so the client can ask first.
   *
   * With `cascade` (the user confirmed): deletes the unit AND its duties, freeing their windows.
   */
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

  /**
   * Without transactions, in an order that never leaves a duty without its unit:
   * 1. Mark the unit `deleting` (atomic): from here it takes no new reservations.
   * 2. Delete its duties. 3. Delete the unit. 4. Delete its duties again: one whose reservation
   *    landed before step 1 may have been saved after step 2.
   * DutiesService re-checks the unit after saving a duty and undoes it if the unit is gone or
   * being deleted, so a duty saved after step 4 removes itself.
   */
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
