import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { HydratedDocument } from 'mongoose';
import { MAX_URL_LENGTH } from '../../links/link-policy';

export const MEDIA_TYPES = ['movie', 'tv'] as const;
export type MediaType = (typeof MEDIA_TYPES)[number];

/** Host allowlist is env-driven and enforced in the admin DTO; the schema only blocks non-https. */
@Schema({ _id: false })
export class CloudLink {
  @Prop({ required: true, trim: true, maxlength: 100 })
  label!: string;

  @Prop({
    required: true,
    trim: true,
    maxlength: MAX_URL_LENGTH,
    match: /^https:\/\//i,
  })
  url!: string;

  @Prop({ trim: true, maxlength: 20 })
  quality?: string;

  @Prop({ trim: true, maxlength: 20 })
  size?: string;

  @Prop({ required: true, trim: true, lowercase: true, maxlength: 253 })
  host!: string;
}
export const CloudLinkSchema = SchemaFactory.createForClass(CloudLink);

@Schema({ timestamps: true })
export class MovieLink {
  @Prop({ required: true, min: 1, validate: Number.isInteger })
  tmdbId!: number;

  @Prop({ type: String, required: true, enum: MEDIA_TYPES, default: 'movie' })
  mediaType!: MediaType;

  @Prop({ type: [CloudLinkSchema], default: [] })
  links!: CloudLink[];

  @Prop({ default: false })
  published!: boolean;

  createdAt!: Date;
  updatedAt!: Date;
}
export type MovieLinkDocument = HydratedDocument<MovieLink>;
export const MovieLinkSchema = SchemaFactory.createForClass(MovieLink);
// TMDB movie and TV ids are separate id spaces, so uniqueness is per (tmdbId, mediaType).
MovieLinkSchema.index({ tmdbId: 1, mediaType: 1 }, { unique: true });
MovieLinkSchema.index({ published: 1, updatedAt: -1 });
