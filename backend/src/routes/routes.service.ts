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

// Routes
import { Route } from '@routes/route.schema.js';

type RouteRecord = Route & { _id: Types.ObjectId };

@Injectable()
export class RoutesService {
  constructor(
    @InjectModel(Route.name) private readonly routeModel: Model<Route>,
    @InjectModel(Duty.name) private readonly dutyModel: Model<Duty>,
  ) {}

  async findAll(): Promise<RouteResponse[]> {
    const routes = await this.routeModel
      .find()
      .sort({ createdAt: -1 })
      .lean<RouteRecord[]>();
    return routes.map(toResponse);
  }

  async findOne(id: string): Promise<RouteResponse> {
    const route = await this.routeModel.findById(id).lean<RouteRecord>();
    return route ? toResponse(route) : notFound();
  }

  async create(input: RouteInput): Promise<RouteResponse> {
    const route = await this.routeModel.create(input);
    return toResponse(route.toObject());
  }

  /**
   * Replaces name and points in ONE conditional statement: it only matches if the route is still
   * at the version the client loaded, and bumps the version in the same write. Of two people
   * saving at once, one commits and the other gets 409 instead of silently losing their changes.
   */
  async update(id: string, input: RouteUpdateInput): Promise<RouteResponse> {
    const { version, name, points } = input;
    const route = await this.routeModel
      .findOneAndUpdate(
        // Routes stored before `version` existed have no field: they count as version 0.
        { _id: id, version: version === 0 ? { $in: [0, null] } : version },
        { $set: { name, points }, $inc: { version: 1 } },
        { returnDocument: 'after', runValidators: true },
      )
      .lean<RouteRecord>();
    if (route) return toResponse(route);

    if (await this.routeModel.exists({ _id: id })) {
      throw new ConflictException({
        statusCode: 409,
        error: 'Conflict',
        errorCode: 'ROUTE_CHANGED',
        message:
          'Otra persona modificó esta ruta mientras la editabas. Carga la versión actual y vuelve a aplicar tus cambios',
      });
    }
    notFound();
  }

  /**
   * A route with duties is not deleted: the duties would point to nothing. Without transactions,
   * "check, then delete" leaves a gap where a duty can be assigned in between, so it is checked
   * again after deleting: if a duty slipped in, the route is put back and the delete is refused.
   * Assigning a duty does the mirror check (DutiesService), so one of the two always notices.
   */
  async remove(id: string): Promise<void> {
    await this.assertNoDuties(id);
    const deleted = await this.routeModel.findOneAndDelete({ _id: id }).lean();
    if (!deleted) notFound();

    if (await this.dutyModel.exists({ route: deleted._id })) {
      await this.routeModel.collection.insertOne(deleted);
      routeHasDuties();
    }
  }

  private async assertNoDuties(id: string): Promise<void> {
    if (await this.dutyModel.exists({ route: id })) routeHasDuties();
  }
}

function toResponse(route: RouteRecord): RouteResponse {
  return {
    id: route._id.toString(),
    name: route.name,
    points: route.points.map(({ name, lat, lng }) => ({
      ...(name ? { name } : {}),
      lat,
      lng,
    })),
    version: route.version ?? 0,
    createdAt: route.createdAt.toISOString(),
    updatedAt: route.updatedAt.toISOString(),
  };
}

function notFound(): never {
  throw new NotFoundException('Ruta no encontrada');
}

function routeHasDuties(): never {
  throw new ConflictException(
    'La ruta tiene duties asignados; elimínalos antes de borrarla',
    { errorCode: 'ROUTE_HAS_DUTIES' },
  );
}
