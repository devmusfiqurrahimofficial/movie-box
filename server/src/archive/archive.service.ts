import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { FreeVideo } from '../database/schemas/free-video.schema';
import type { MovieSummary } from '../movies/movie.mapper';
import { TmdbService } from '../tmdb/tmdb.service';
import type { TmdbMovie } from '../tmdb/tmdb.types';
import {
  ARCHIVE_COLLECTIONS,
  ARCHIVE_ID,
  archiveYear,
  isOpenLicense,
  pickMatch,
  titleCandidates,
  type ArchiveDoc,
} from './archive-match';

const IA = 'https://archive.org';
const TIMEOUT_MS = 15_000;
const CONCURRENCY = 5;
/** Matched and saved in batches so progress shows and memory stays flat. */
const BATCH = 100;
export const PAGE_SIZE = 20;
/**
 * IA licenses are the uploader's own claim. Auto-import only films released by 1977 (the end of the US
 * notice/renewal era where public domain classics come from); a mislabeled modern upload is far more
 * likely to be piracy. Newer openly licensed films can still be added by hand (setManual).
 */
export const AUTO_IMPORT_MAX_YEAR = 1977;

export interface ImportStatus {
  running: boolean;
  /** Openly licensed, dated items found. */
  scanned: number;
  checked: number;
  matched: number;
  added: number;
  startedAt: string | null;
  finishedAt: string | null;
  failed: boolean;
}
export interface PlayablePage {
  page: number;
  totalPages: number;
  totalResults: number;
  results: MovieSummary[];
}

const rating = (v: number | undefined) => Math.round((v ?? 0) * 10) / 10;
const snapshot = (
  m: Pick<
    TmdbMovie,
    'title' | 'poster_path' | 'backdrop_path' | 'release_date' | 'vote_average'
  >,
) => ({
  title: m.title,
  posterPath: m.poster_path ?? null,
  backdropPath: m.backdrop_path ?? null,
  releaseDate: m.release_date || null,
  rating: rating(m.vote_average),
});

/** Full movies from the Internet Archive's public-domain / Creative Commons feature films. */
@Injectable()
export class ArchiveService {
  private readonly logger = new Logger(ArchiveService.name);

  constructor(
    private readonly tmdb: TmdbService,
    @InjectModel(FreeVideo.name) private readonly videos: Model<FreeVideo>,
  ) {}

  // shortcut: job state lives in this process (single API instance); use a queue/Mongo for several.
  private status: ImportStatus = {
    running: false,
    scanned: 0,
    checked: 0,
    matched: 0,
    added: 0,
    startedAt: null,
    finishedAt: null,
    failed: false,
  };

  importStatus(): ImportStatus {
    return { ...this.status };
  }

  /**
   * Start importing the `limit` most-downloaded openly licensed IA feature films in the background
   * (the full set takes ~15 min); poll importStatus(). One import at a time.
   */
  startImport(limit: number): ImportStatus {
    if (this.status.running)
      throw new ConflictException('An import is already running');
    const status: ImportStatus = {
      running: true,
      scanned: 0,
      checked: 0,
      matched: 0,
      added: 0,
      startedAt: new Date().toISOString(),
      finishedAt: null,
      failed: false,
    };
    this.status = status;
    void this.runImport(limit, status)
      .catch((err) => {
        status.failed = true;
        this.logger.error(`archive import failed: ${String(err)}`);
      })
      .finally(() => {
        status.running = false;
        status.finishedAt = new Date().toISOString();
      });
    return this.importStatus();
  }

  /** Match each item to TMDB and add new matches. Existing entries (and admin choices) are left alone. */
  private async runImport(limit: number, status: ImportStatus): Promise<void> {
    const docs = await this.featureFilms(limit);
    status.scanned = docs.length;
    // Batches in download order, writes sequential: if two IA items map to one movie, the popular copy wins.
    for (let start = 0; start < docs.length; start += BATCH) {
      const batch = docs.slice(start, start + BATCH);
      const matches = await this.matchAll(batch);
      for (const [i, m] of matches.entries()) {
        if (!m || Number(m.release_date?.slice(0, 4)) > AUTO_IMPORT_MAX_YEAR)
          continue;
        status.matched++;
        const res = await this.videos.updateOne(
          { tmdbId: m.id },
          {
            $setOnInsert: {
              tmdbId: m.id,
              archiveId: batch[i].identifier,
              downloads: batch[i].downloads,
              manual: false,
              ...snapshot(m),
            },
          },
          { upsert: true, runValidators: true },
        );
        status.added += res.upsertedCount;
      }
      status.checked = start + batch.length;
    }
    this.logger.log(
      `archive import: ${status.scanned} scanned, ${status.matched} matched, ${status.added} added`,
    );
  }

  private async matchAll(docs: ArchiveDoc[]): Promise<(TmdbMovie | null)[]> {
    const matches: (TmdbMovie | null)[] = docs.map(() => null);
    let next = 0;
    const worker = async () => {
      while (next < docs.length) {
        const i = next++;
        matches[i] = await this.match(docs[i]).catch(() => null);
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    return matches;
  }

  /** Admin override: attach a specific IA item (must be an openly licensed video). */
  async setManual(tmdbId: number, archiveId: string): Promise<FreeVideo> {
    if (!ARCHIVE_ID.test(archiveId))
      throw new BadRequestException('Invalid Internet Archive id');
    const meta = await this.getJson<{
      metadata?: {
        mediatype?: unknown;
        licenseurl?: unknown;
        downloads?: unknown;
      };
    }>(`${IA}/metadata/${archiveId}`);
    if (
      meta.metadata?.mediatype !== 'movies' ||
      !isOpenLicense(meta.metadata.licenseurl)
    )
      throw new BadRequestException(
        'Not an openly licensed (public domain / Creative Commons) Internet Archive video',
      );
    const movie = await this.tmdb.details(tmdbId); // 404 for unknown ids
    const doc = await this.videos
      .findOneAndUpdate(
        { tmdbId },
        { $set: { tmdbId, archiveId, manual: true, ...snapshot(movie) } },
        { upsert: true, new: true, runValidators: true },
      )
      .lean();
    return doc;
  }

  async get(tmdbId: number): Promise<FreeVideo> {
    const doc = await this.videos.findOne({ tmdbId }).lean();
    if (!doc) throw new NotFoundException();
    return doc;
  }

  async remove(tmdbId: number): Promise<void> {
    const res = await this.videos.deleteOne({ tmdbId });
    if (res.deletedCount === 0) throw new NotFoundException();
  }

  /** What the movie page embeds, if anything. */
  async forMovie(
    tmdbId: number,
  ): Promise<{ source: 'archive'; id: string } | null> {
    const doc = await this.videos
      .findOne({ tmdbId }, { archiveId: 1, _id: 0 })
      .lean();
    return doc ? { source: 'archive', id: doc.archiveId } : null;
  }

  async list(page: number): Promise<PlayablePage> {
    const [total, docs] = await Promise.all([
      this.videos.countDocuments(),
      this.videos
        .find()
        .sort({ downloads: -1, tmdbId: 1 })
        .skip((page - 1) * PAGE_SIZE)
        .limit(PAGE_SIZE)
        .lean(),
    ]);
    return {
      page,
      totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
      totalResults: total,
      results: docs.map((d) => ({
        id: d.tmdbId,
        title: d.title,
        overview: '',
        posterPath: d.posterPath,
        backdropPath: d.backdropPath,
        releaseDate: d.releaseDate,
        rating: d.rating,
        genreIds: [],
        available: true,
      })),
    };
  }

  private async featureFilms(limit: number): Promise<ArchiveDoc[]> {
    const q = new URLSearchParams({
      // License filtered here to keep the response small; re-checked strictly below.
      q: `collection:(${ARCHIVE_COLLECTIONS.join(' OR ')}) AND mediatype:movies AND licenseurl:*creativecommons.org*`,
      sort: 'downloads desc',
      rows: String(limit),
      page: '1',
      output: 'json',
    });
    for (const f of ['identifier', 'title', 'year', 'downloads', 'licenseurl'])
      q.append('fl[]', f);
    const res = await this.getJson<{
      response?: { docs?: Record<string, unknown>[] };
    }>(`${IA}/advancedsearch.php?${q.toString()}`, 60_000);
    // IA sometimes answers 200 with an error body: fail loudly rather than "done, 0 films".
    if (!Array.isArray(res.response?.docs)) {
      this.logger.error('Internet Archive search returned no result list');
      throw new BadGatewayException();
    }
    return res.response.docs.flatMap((d) => {
      const { identifier, title, downloads, licenseurl } = d;
      if (typeof identifier !== 'string' || !ARCHIVE_ID.test(identifier))
        return [];
      if (typeof title !== 'string' || !isOpenLicense(licenseurl)) return [];
      const year = archiveYear(d.year, title);
      if (!year) return [];
      return [{ identifier, title, year, downloads: Number(downloads) || 0 }];
    });
  }

  private async match(doc: ArchiveDoc): Promise<TmdbMovie | null> {
    for (const title of titleCandidates(doc.title)) {
      const { results } = await this.tmdb.searchMovie(title);
      const m = pickMatch(results, title, doc.year);
      if (m) return m;
    }
    return null;
  }

  private async getJson<T>(url: string, timeoutMs = TIMEOUT_MS): Promise<T> {
    let res: Response;
    try {
      res = await fetch(url, {
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      this.logger.error(`Internet Archive request failed: ${String(err)}`);
      throw new BadGatewayException();
    }
    if (!res.ok) {
      this.logger.error(
        `Internet Archive ${res.status} for ${new URL(url).pathname}`,
      );
      throw new BadGatewayException();
    }
    try {
      return (await res.json()) as T;
    } catch {
      throw new BadGatewayException();
    }
  }
}
