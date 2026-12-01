import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ _id: false })
export class RoutePoint {
  @Prop({ trim: true })
  name?: string;

  @Prop({ required: true, min: -90, max: 90 })
  lat: number;

  @Prop({ required: true, min: -180, max: 180 })
  lng: number;
}

const RoutePointSchema = SchemaFactory.createForClass(RoutePoint);

@Schema({ timestamps: true, versionKey: false })
export class Route {
  @Prop({ required: true, trim: true })
  name: string;

  // Embedded: always read with the route, order matters, and the list is bounded (max 100).
  @Prop({ type: [RoutePointSchema], required: true })
  points: RoutePoint[];

  createdAt: Date;
  updatedAt: Date;
}

export const RouteSchema = SchemaFactory.createForClass(Route);
