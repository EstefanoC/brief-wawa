// NestJS
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

// Libraries
import { SchemaTypes, Types } from 'mongoose';

/** A route driven by a unit during [start, end). The end is stored explicitly, as the brief requires. */
@Schema({ timestamps: true, versionKey: false })
export class Duty {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Route', required: true })
  route: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'Unit', required: true })
  unit: Types.ObjectId;

  @Prop({ required: true })
  start: Date;

  @Prop({ required: true })
  end: Date;

  // The unit's busy window this duty holds. Doubles as a version: an edit only commits if the
  // duty still holds the window it read, so concurrent edits can't leave duty and unit out of sync.
  @Prop({ type: SchemaTypes.ObjectId, required: true })
  windowId: Types.ObjectId;

  createdAt: Date;
  updatedAt: Date;
}

export const DutySchema = SchemaFactory.createForClass(Duty);

// The route detail view lists a route's duties in time order.
DutySchema.index({ route: 1, start: 1 });
// Listing a unit's duties.
DutySchema.index({ unit: 1, start: 1 });
