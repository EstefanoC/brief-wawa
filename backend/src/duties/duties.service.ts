// NestJS
import { InjectModel } from '@nestjs/mongoose';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

// Libraries
import { type Model, Types } from 'mongoose';

// Duties
import { Duty } from '@duties/duty.schema.js';

// Routes
import { Route } from '@routes/route.schema.js';

// Units
import { Unit } from '@units/unit.schema.js';
import { toUnitResponse } from '@units/units.service.js';

type PopulatedDuty = Omit<Duty, 'unit'> & {
  _id: Types.ObjectId;
  unit: { _id: Types.ObjectId; code: string; name?: string; version?: number };
};

type Window = { unitId: string; start: Date; end: Date };

/**
 * Busy windows that collide with [start, end). Windows are half-open: a duty ending at 10:00 and
 * one starting at 10:00 don't overlap. `ignoreDutyId` leaves out the windows of the duty being
 * edited, so moving a duty within its own slot isn't a conflict with itself.
 */
function overlapping(start: Date, end: Date, ignoreDutyId?: Types.ObjectId) {
  return {
    start: { $lt: end },
    end: { $gt: start },
    ...(ignoreDutyId ? { dutyId: { $ne: ignoreDutyId } } : {}),
  };
}

/**
 * Integrity under concurrency, without transactions (the local MongoDB is standalone).
 *
 * Every duty holds a window in its unit's `busy` array. A window is only ever added by ONE
 * conditional update that matches the unit only if no other window overlaps, and pushes the new
 * one in the same statement. MongoDB applies filter + update to a single document atomically, so
 * of two concurrent requests for overlapping windows on the same unit, exactly one matches.
 * Create and edit both go through that reservation; nothing reads, checks and then writes.
 *
 * Failure mode: a crash between reserving a window and writing the duty leaves a window without
 * a duty. That blocks the slot (safe side: it can never allow an overlap) and is the trade-off of
 * not using transactions.
 */
@Injectable()
export class DutiesService {
  constructor(
    @InjectModel(Duty.name) private readonly dutyModel: Model<Duty>,
    @InjectModel(Unit.name) private readonly unitModel: Model<Unit>,
    @InjectModel(Route.name) private readonly routeModel: Model<Route>,
  ) {}

  async findAll(filter: {
    routeId?: string;
    unitId?: string;
  }): Promise<DutyResponse[]> {
    const duties = await this.dutyModel
      .find({
        ...(filter.routeId ? { route: filter.routeId } : {}),
        ...(filter.unitId ? { unit: filter.unitId } : {}),
      })
      .sort({ start: 1 })
      .populate('unit', 'code name version')
      .lean<PopulatedDuty[]>();
    return duties.map(toResponse);
  }

  /**
   * 1. Reserve the window on the unit. 2. Insert the duty. 3. Check the route and the unit again:
   * either may have been deleted between the reservation and the insert (RoutesService.remove and
   * UnitsService.remove with cascade do the mirror check). If anything fails, the duty and its
   * window are undone.
   */
  async create(input: DutyInput): Promise<DutyResponse> {
    const window = toWindow(input);
    await this.assertRouteExists(input.routeId);

    const dutyId = new Types.ObjectId();
    const windowId = await this.reserve(window, dutyId);
    try {
      await this.dutyModel.create({
        _id: dutyId,
        route: input.routeId,
        unit: input.unitId,
        ...dates(window),
        windowId,
      });
      await this.assertRouteExists(input.routeId);
      await this.assertUnitAvailable(input.unitId);
    } catch (error) {
      await this.dutyModel.deleteOne({ _id: dutyId, windowId });
      await this.release(window.unitId, windowId);
      throw error;
    }
    return this.findOne(dutyId);
  }

  /**
   * Replaces a duty's route, unit and window, under the same rule as `create`:
   * 1. Reserve the new window (on the new unit, if it changes), ignoring the duty's own windows.
   * 2. Commit the duty only if it still holds the window read at the start. If another request
   *    edited or deleted it meanwhile, nothing is committed and the new window is released.
   * 3. Release the old window.
   * Between 1 and 3 the duty briefly holds both windows, which only ever blocks more, never less.
   */
  async update(id: string, input: DutyInput): Promise<DutyResponse> {
    const current = await this.dutyModel.findById(id).lean();
    if (!current) {
      throw new NotFoundException('Duty no encontrado');
    }
    const window = toWindow(input);
    await this.assertRouteExists(input.routeId);

    const windowId = await this.reserve(window, current._id);
    try {
      const committed = await this.dutyModel.updateOne(
        { _id: current._id, windowId: current.windowId },
        {
          $set: {
            route: input.routeId,
            unit: input.unitId,
            ...dates(window),
            windowId,
          },
        },
      );
      if (committed.matchedCount === 0) {
        throw (await this.dutyModel.exists({ _id: current._id }))
          ? new ConflictException({
              statusCode: 409,
              error: 'Conflict',
              errorCode: 'DUTY_CHANGED',
              message:
                'Otra persona modificó este duty al mismo tiempo. Recarga y vuelve a intentarlo',
            })
          : new NotFoundException('Duty no encontrado');
      }
    } catch (error) {
      await this.release(window.unitId, windowId);
      throw error;
    }

    // The route or the new unit may have been deleted after the first check (see create). The old
    // window is still held at this point, so the duty can go back to exactly what it was.
    const routeGone = !(await this.routeModel.exists({ _id: input.routeId }));
    const unitGone = !routeGone && !(await this.isUnitAvailable(input.unitId));
    if (routeGone || unitGone) {
      await this.dutyModel.updateOne(
        { _id: current._id, windowId },
        {
          $set: {
            route: current.route,
            unit: current.unit,
            start: current.start,
            end: current.end,
            windowId: current.windowId,
          },
        },
      );
      await this.release(window.unitId, windowId);
      throw new NotFoundException(
        routeGone ? 'La ruta no existe' : 'La unidad no existe',
      );
    }

    await this.release(current.unit, current.windowId);
    return this.findOne(current._id);
  }

  private async isUnitAvailable(unitId: string): Promise<boolean> {
    return Boolean(
      await this.unitModel.exists({ _id: unitId, deleting: { $ne: true } }),
    );
  }

  private async assertUnitAvailable(unitId: string): Promise<void> {
    if (!(await this.isUnitAvailable(unitId))) {
      throw new NotFoundException('La unidad no existe');
    }
  }

  async remove(id: string): Promise<void> {
    // Delete the duty first, then free the window: if the second step fails, the window stays
    // blocked (safe) instead of freeing a slot that a duty still occupies.
    const duty = await this.dutyModel.findByIdAndDelete(id).lean();
    if (!duty) {
      throw new NotFoundException('Duty no encontrado');
    }
    await this.release(duty.unit, duty.windowId);
  }

  /** The atomic step: pushes the window only if no other window on the unit overlaps it. */
  private async reserve(
    window: Window,
    dutyId: Types.ObjectId,
  ): Promise<Types.ObjectId> {
    const windowId = new Types.ObjectId();
    const reservation = await this.unitModel.updateOne(
      {
        _id: window.unitId,
        // A unit being deleted with its duties (UnitsService.remove) takes no new reservations.
        deleting: { $ne: true },
        busy: {
          $not: { $elemMatch: overlapping(window.start, window.end, dutyId) },
        },
      },
      { $push: { busy: { windowId, dutyId, ...dates(window) } } },
    );
    if (reservation.matchedCount === 0) {
      return this.explainRejectedReservation(window, dutyId);
    }
    return windowId;
  }

  private async release(
    unitId: string | Types.ObjectId,
    windowId: Types.ObjectId,
  ): Promise<void> {
    await this.unitModel.updateOne(
      { _id: unitId },
      { $pull: { busy: { windowId } } },
    );
  }

  private async assertRouteExists(routeId: string): Promise<void> {
    if (!(await this.routeModel.exists({ _id: routeId }))) {
      throw new NotFoundException('La ruta no existe');
    }
  }

  private async findOne(id: Types.ObjectId): Promise<DutyResponse> {
    const duty = await this.dutyModel
      .findById(id)
      .populate('unit', 'code name version')
      .lean<PopulatedDuty>();
    if (!duty) {
      throw new NotFoundException('Duty no encontrado');
    }
    return toResponse(duty);
  }

  /** The reservation matched nothing: either the unit doesn't exist, or a window overlaps. */
  private async explainRejectedReservation(
    window: Window,
    dutyId: Types.ObjectId,
  ): Promise<never> {
    const unit = await this.unitModel
      .findOne(
        { _id: window.unitId, deleting: { $ne: true } },
        {
          code: 1,
          busy: { $elemMatch: overlapping(window.start, window.end, dutyId) },
        },
      )
      .lean<{
        code: string;
        busy?: { dutyId: Types.ObjectId; start: Date; end: Date }[];
      }>();
    if (!unit) {
      throw new NotFoundException('La unidad no existe');
    }
    // The overlapping duty may have been deleted since; the reservation was still refused.
    const conflict = unit.busy?.[0];
    throw new ConflictException({
      statusCode: 409,
      error: 'Conflict',
      errorCode: 'DUTY_OVERLAP',
      message: `La unidad ${unit.code} ya tiene un duty que se solapa con ese horario`,
      ...(conflict
        ? {
            conflict: {
              dutyId: conflict.dutyId.toString(),
              start: conflict.start.toISOString(),
              end: conflict.end.toISOString(),
            },
          }
        : {}),
    });
  }
}

function toWindow(input: DutyInput): Window {
  return {
    unitId: input.unitId,
    start: new Date(input.start),
    end: new Date(input.end),
  };
}

function dates(window: Window) {
  return { start: window.start, end: window.end };
}

function toResponse(duty: PopulatedDuty): DutyResponse {
  return {
    id: duty._id.toString(),
    routeId: duty.route.toString(),
    unit: toUnitResponse(duty.unit),
    start: duty.start.toISOString(),
    end: duty.end.toISOString(),
  };
}
