import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ARCHIVE_ID } from '../../archive/archive-match';

/**
 * A full movie playable on the site: an openly licensed Internet Archive item matched to a TMDB movie.
 * Keeps a TMDB summary snapshot so lists render without TMDB calls.
 */
@Schema({ versionKey: false, timestamps: true, collection: 'free_videos' })
export class FreeVideo {
  @Prop({ required: true, unique: true, min: 1, validate: Number.isInteger })
  tmdbId!: number;

  @Prop({ required: true, match: ARCHIVE_ID })
  archiveId!: string;

  /** IA download count: popularity order for lists. */
  @Prop({ required: true, default: 0, min: 0 })
  downloads!: number;

  /** Set by an admin: a later import never overwrites it. */
  @Prop({ required: true, default: false })
  manual!: boolean;

  @Prop({ required: true, trim: true, maxlength: 300 })
  title!: string;

  @Prop({ type: String, default: null })
  posterPath!: string | null;

  @Prop({ type: String, default: null })
  backdropPath!: string | null;

  @Prop({ type: String, default: null })
  releaseDate!: string | null;

  @Prop({ required: true, default: 0, min: 0, max: 10 })
  rating!: number;
}
export const FreeVideoSchema = SchemaFactory.createForClass(FreeVideo);
FreeVideoSchema.index({ downloads: -1 });
