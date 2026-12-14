import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

/** Movie detail page views (movies only, so tmdbId alone is unique). */
@Schema({ versionKey: false })
export class ViewStat {
  @Prop({ required: true, unique: true, min: 1, validate: Number.isInteger })
  tmdbId!: number;

  @Prop({ required: true, default: 0, min: 0 })
  count!: number;
}
export const ViewStatSchema = SchemaFactory.createForClass(ViewStat);
ViewStatSchema.index({ count: -1 });
