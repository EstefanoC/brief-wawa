// NestJS
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

// Libraries
import { SchemaTypes, Types } from 'mongoose';

/** A time window this unit is committed to, copied from one of its duties. */
@Schema({ _id: false })
export class BusyWindow {
  // Identifies this reservation. The duty stores the id of its current window, so an edit can
  // swap windows and still tell its own reservation apart from a concurrent edit's.
  @Prop({ type: SchemaTypes.ObjectId, required: true })
  windowId: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, required: true })
  dutyId: Types.ObjectId;

  @Prop({ required: true })
  start: Date;

  @Prop({ required: true })
  end: Date;
}

const BusyWindowSchema = SchemaFactory.createForClass(BusyWindow);

@Schema({ timestamps: true, versionKey: false })
export class Unit {
  // Upper-cased by the request schema, so "bus-01" and "BUS-01" are the same unit.
  @Prop({ required: true, trim: true })
  code: string;

  @Prop({ trim: true })
  name?: string;

  // The unit's schedule lives in its own document so that "no overlap" can be checked and
  // written in one atomic update (see DutiesService). Never returned by the API.
  @Prop({ type: [BusyWindowSchema], default: [] })
  busy: BusyWindow[];

  // Incremented by every edit of code or name (not by duty reservations). An edit only commits if
  // the unit is still at the version the client loaded: concurrent edits can't overwrite each other.
  @Prop({ default: 0 })
  version: number;

  // Set while the unit is being deleted together with its duties (UnitsService.remove): from then
  // on it takes no new reservations, so no duty can be assigned to it halfway through.
  @Prop()
  deleting?: boolean;

  createdAt: Date;
  updatedAt: Date;
}

export const UnitSchema = SchemaFactory.createForClass(Unit);

// Two units can't share a code, however many requests race to create one.
UnitSchema.index({ code: 1 }, { unique: true });
