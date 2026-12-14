import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

/** One row per live refresh token; deleted on use (rotation) and auto-purged by Mongo after expiry. */
@Schema({ versionKey: false })
export class RefreshToken {
  @Prop({ required: true, unique: true })
  jtiHash!: string;

  @Prop({ required: true })
  expiresAt!: Date;
}
export const RefreshTokenSchema = SchemaFactory.createForClass(RefreshToken);
RefreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
