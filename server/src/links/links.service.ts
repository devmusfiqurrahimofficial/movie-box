import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import mongoose, { Model } from 'mongoose';
import { FreeVideo } from '../database/schemas/free-video.schema';
import {
  CloudLink,
  MediaType,
  MovieLink,
} from '../database/schemas/movie-link.schema';

export type CloudLinkView = Pick<
  CloudLink,
  'label' | 'url' | 'quality' | 'size' | 'host'
>;

/** Public read side of cloud links: only published entries with at least one link. */
@Injectable()
export class LinksService {
  constructor(
    @InjectModel(MovieLink.name) private readonly links: Model<MovieLink>,
    @InjectModel(FreeVideo.name) private readonly videos: Model<FreeVideo>,
  ) {}

  /** Which of `ids` are watchable here (published links, or a full movie to play) — indexed queries for a whole page. */
  async availableIds(
    ids: number[],
    mediaType: MediaType = 'movie',
  ): Promise<Set<number>> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return new Set();
    const ids$ = mongoose.trusted({ $in: unique });
    const [docs, videos] = await Promise.all([
      this.links
        .find(
          {
            tmdbId: ids$,
            mediaType,
            published: true,
            'links.0': mongoose.trusted({ $exists: true }),
          },
          { tmdbId: 1, _id: 0 },
        )
        .lean(),
      mediaType === 'movie'
        ? this.videos.find({ tmdbId: ids$ }, { tmdbId: 1, _id: 0 }).lean()
        : [],
    ]);
    return new Set([...docs, ...videos].map((d) => d.tmdbId));
  }

  async published(
    tmdbId: number,
    mediaType: MediaType = 'movie',
  ): Promise<CloudLinkView[]> {
    const doc = await this.links
      .findOne({ tmdbId, mediaType, published: true }, { links: 1, _id: 0 })
      .lean();
    return (doc?.links ?? []).map(({ label, url, quality, size, host }) => ({
      label,
      url,
      quality,
      size,
      host,
    }));
  }
}
