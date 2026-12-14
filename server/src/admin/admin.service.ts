import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import type { Env } from '../config/env';
import {
  CloudLink,
  MediaType,
  MovieLink,
} from '../database/schemas/movie-link.schema';
import { ViewStat } from '../database/schemas/view-stat.schema';
import { toCloudLink } from '../links/link-policy';
import { TmdbService } from '../tmdb/tmdb.service';
import type {
  ImportItemDto,
  ListLinksQueryDto,
  UpsertLinksDto,
} from './admin.dto';

export interface LinkEntry {
  tmdbId: number;
  mediaType: MediaType;
  title: string | null;
  posterPath: string | null;
  published: boolean;
  links: CloudLink[];
  updatedAt: Date;
}

export interface AdminStats {
  titles: number;
  publishedTitles: number;
  links: number;
  topViewed: { tmdbId: number; count: number; title: string | null }[];
  recent: LinkEntry[];
}

const PAGE_SIZE = 20;

/** Emptying a title's links always unpublishes it, so "published" never means "nothing to watch". */
const linkUpdate = (links: CloudLink[], published?: boolean) => ({
  links,
  ...(links.length === 0
    ? { published: false }
    : published !== undefined && { published }),
});
const STATS_LIMIT = 10;

type LeanLink = MovieLink & { updatedAt: Date };

@Injectable()
export class AdminService {
  private readonly allowedHosts: string[];

  constructor(
    @InjectModel(MovieLink.name) private readonly links: Model<MovieLink>,
    @InjectModel(ViewStat.name) private readonly views: Model<ViewStat>,
    private readonly tmdb: TmdbService,
    config: ConfigService<Env, true>,
  ) {
    this.allowedHosts = config.get('ALLOWED_LINK_HOSTS', { infer: true });
  }

  async list(q: ListLinksQueryDto) {
    const filter: Partial<Pick<MovieLink, 'published' | 'mediaType'>> = {};
    if (q.published !== undefined) filter.published = q.published;
    if (q.mediaType) filter.mediaType = q.mediaType;
    const [docs, total] = await Promise.all([
      this.links
        .find(filter)
        .sort({ updatedAt: -1 })
        .skip((q.page - 1) * PAGE_SIZE)
        .limit(PAGE_SIZE)
        .lean<LeanLink[]>(),
      this.links.countDocuments(filter),
    ]);
    return {
      page: q.page,
      totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
      total,
      results: await this.withTitles(docs),
    };
  }

  async get(tmdbId: number, mediaType: MediaType): Promise<LinkEntry> {
    const doc = await this.links
      .findOne({ tmdbId, mediaType })
      .lean<LeanLink>();
    if (!doc) throw new NotFoundException();
    return (await this.withTitles([doc]))[0];
  }

  async upsert(tmdbId: number, dto: UpsertLinksDto): Promise<LinkEntry> {
    const links = this.checkLinks(dto.links, dto.published);
    // Catch typos in the id before saving: the title must exist on TMDB (404 otherwise).
    if (dto.mediaType === 'movie') await this.tmdb.details(tmdbId);
    await this.links.updateOne(
      { tmdbId, mediaType: dto.mediaType },
      { $set: linkUpdate(links, dto.published) },
      { upsert: true, runValidators: true },
    );
    return this.get(tmdbId, dto.mediaType);
  }

  async setPublished(tmdbId: number, mediaType: MediaType, published: boolean) {
    if (published) {
      const doc = await this.links
        .findOne({ tmdbId, mediaType }, { links: 1 })
        .lean();
      if (!doc) throw new NotFoundException();
      if (doc.links.length === 0)
        throw new BadRequestException(
          'Add at least one link before publishing',
        );
    }
    const res = await this.links.updateOne(
      { tmdbId, mediaType },
      { $set: { published } },
    );
    if (res.matchedCount === 0) throw new NotFoundException();
    return this.get(tmdbId, mediaType);
  }

  async remove(tmdbId: number, mediaType: MediaType): Promise<void> {
    const res = await this.links.deleteOne({ tmdbId, mediaType });
    if (res.deletedCount === 0) throw new NotFoundException();
  }

  /** All-or-nothing: every item is validated before anything is written. */
  async import(items: ImportItemDto[]) {
    const seen = new Set<string>();
    const ops = items.map((item, i) => {
      const key = `${item.mediaType}:${item.tmdbId}`;
      if (seen.has(key))
        throw new BadRequestException(
          `items[${i}]: duplicate of an earlier item (${key})`,
        );
      seen.add(key);
      let links: CloudLink[];
      try {
        links = this.checkLinks(item.links, item.published);
      } catch (err) {
        throw new BadRequestException(
          `items[${i}] (tmdbId ${item.tmdbId}): ${(err as Error).message}`,
        );
      }
      return {
        updateOne: {
          filter: { tmdbId: item.tmdbId, mediaType: item.mediaType },
          update: {
            $set: linkUpdate(links, item.published),
          },
          upsert: true,
        },
      };
    });
    const res = await this.links.bulkWrite(ops, { ordered: true });
    return {
      created: res.upsertedCount,
      updated: res.modifiedCount,
      total: items.length,
    };
  }

  async stats(): Promise<AdminStats> {
    const [titles, publishedTitles, linkCount, top, recent] = await Promise.all(
      [
        this.links.countDocuments(),
        this.links.countDocuments({ published: true }),
        this.links.aggregate<{ n: number }>([
          { $group: { _id: null, n: { $sum: { $size: '$links' } } } },
        ]),
        this.views.find().sort({ count: -1 }).limit(STATS_LIMIT).lean(),
        this.links
          .find()
          .sort({ updatedAt: -1 })
          .limit(STATS_LIMIT)
          .lean<LeanLink[]>(),
      ],
    );
    const titlesById = await this.movieTitles(top.map((v) => v.tmdbId));
    return {
      titles,
      publishedTitles,
      links: linkCount[0]?.n ?? 0,
      topViewed: top.map((v) => ({
        tmdbId: v.tmdbId,
        count: v.count,
        title: titlesById.get(v.tmdbId)?.title ?? null,
      })),
      recent: await this.withTitles(recent),
    };
  }

  private checkLinks(
    input: UpsertLinksDto['links'],
    published?: boolean,
  ): CloudLink[] {
    let links: CloudLink[];
    try {
      links = input.map((l) => toCloudLink(l, this.allowedHosts));
    } catch (err) {
      throw new BadRequestException((err as Error).message);
    }
    if (published && links.length === 0)
      throw new BadRequestException('Add at least one link before publishing');
    return links;
  }

  /** Titles come from TMDB (24h cache) — the DB stores only what TMDB doesn't. */
  private async withTitles(docs: LeanLink[]): Promise<LinkEntry[]> {
    const info = await this.movieTitles(
      docs.filter((d) => d.mediaType === 'movie').map((d) => d.tmdbId),
    );
    return docs.map((d) => ({
      tmdbId: d.tmdbId,
      mediaType: d.mediaType,
      // shortcut: TV titles aren't resolved (no TMDB tv-details call yet); add one if TV links get used.
      title:
        d.mediaType === 'movie' ? (info.get(d.tmdbId)?.title ?? null) : null,
      posterPath:
        d.mediaType === 'movie'
          ? (info.get(d.tmdbId)?.posterPath ?? null)
          : null,
      published: d.published,
      links: d.links,
      updatedAt: d.updatedAt,
    }));
  }

  private async movieTitles(ids: number[]) {
    const settled = await Promise.allSettled(
      ids.map((id) => this.tmdb.details(id)),
    );
    const out = new Map<number, { title: string; posterPath: string | null }>();
    settled.forEach((s, i) => {
      if (s.status === 'fulfilled')
        out.set(ids[i], {
          title: s.value.title,
          posterPath: s.value.poster_path ?? null,
        });
    });
    return out;
  }
}
