import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model, Types } from 'mongoose';
import { Duty } from '../duties/duty.schema.js';
import { Route } from './route.schema.js';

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

  async update(id: string, input: RouteInput): Promise<RouteResponse> {
    // One statement that replaces name and points; no read-modify-save.
    const route = await this.routeModel
      .findByIdAndUpdate(
        id,
        { $set: input },
        { returnDocument: 'after', runValidators: true },
      )
      .lean<RouteRecord>();
    return route ? toResponse(route) : notFound();
  }

  async remove(id: string): Promise<void> {
    // A route with duties is not deleted: the duties would point to nothing.
    if (await this.dutyModel.exists({ route: id })) {
      throw new ConflictException(
        'La ruta tiene duties asignados; elimínalos antes de borrarla',
        {
          errorCode: 'ROUTE_HAS_DUTIES',
        },
      );
    }
    const { deletedCount } = await this.routeModel.deleteOne({ _id: id });
    if (deletedCount === 0) notFound();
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
    createdAt: route.createdAt.toISOString(),
    updatedAt: route.updatedAt.toISOString(),
  };
}

function notFound(): never {
  throw new NotFoundException('Ruta no encontrada');
}
