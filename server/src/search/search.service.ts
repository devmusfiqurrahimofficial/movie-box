import { Injectable } from '@nestjs/common';
import { LinksService } from '../links/links.service';
import { MovieSummary, toSummary } from '../movies/movie.mapper';
import { TmdbService } from '../tmdb/tmdb.service';
import type { TmdbMultiResult } from '../tmdb/tmdb.types';
import { fallbackQueries, similarity } from './fuzzy';

export interface PersonSummary {
  id: number;
  name: string;
  profilePath: string | null;
  department: string;
  knownFor: string[];
}

export interface SearchResponse {
  query: string;
  page: number;
  totalPages: number;
  /** true when results came from typo fallback rather than an exact TMDB match */
  fuzzy: boolean;
  movies: MovieSummary[];
  tv: MovieSummary[];
  people: PersonSummary[];
}

export interface Suggestion {
  mediaType: 'movie' | 'tv' | 'person';
  id: number;
  title: string;
  subtitle: string | null; // year or department
  imagePath: string | null;
  available: boolean;
}

/** Below this many direct hits, page 1 also tries typo fallbacks. */
const MIN_DIRECT_RESULTS = 3;
/** Fallback hits must look this much like the query to be kept. */
const MIN_FUZZY_SIMILARITY = 0.55;
const SUGGEST_LIMIT = 8;

interface Scored {
  item: TmdbMultiResult;
  available: boolean;
  score: number;
}

const titleOf = (r: TmdbMultiResult) =>
  r.media_type === 'movie' ? r.title : r.name;
const keyOf = (r: TmdbMultiResult) => `${r.media_type}:${r.id}`;

@Injectable()
export class SearchService {
  constructor(
    private readonly tmdb: TmdbService,
    private readonly links: LinksService,
  ) {}

  async search(q: string, page = 1): Promise<SearchResponse> {
    const { ranked, totalPages, fuzzy } = await this.find(q, page);
    const movies: MovieSummary[] = [];
    const tv: MovieSummary[] = [];
    const people: PersonSummary[] = [];
    for (const { item, available } of ranked) {
      if (item.media_type === 'movie') movies.push(toSummary(item, available));
      else if (item.media_type === 'tv')
        tv.push(
          toSummary(
            {
              ...item,
              title: item.name,
              original_title: item.original_name,
              release_date: item.first_air_date,
            },
            available,
          ),
        );
      else
        people.push({
          id: item.id,
          name: item.name,
          profilePath: item.profile_path ?? null,
          department: item.known_for_department ?? '',
          knownFor: (item.known_for ?? [])
            .map((k) => k.title ?? k.name ?? '')
            .filter(Boolean)
            .slice(0, 3),
        });
    }
    return { query: q, page, totalPages, fuzzy, movies, tv, people };
  }

  async suggest(q: string): Promise<Suggestion[]> {
    const { ranked } = await this.find(q, 1);
    return ranked.slice(0, SUGGEST_LIMIT).map(({ item, available }) => {
      if (item.media_type === 'person')
        return {
          mediaType: 'person',
          id: item.id,
          title: item.name,
          subtitle: item.known_for_department || null,
          imagePath: item.profile_path ?? null,
          available: false,
        };
      const date =
        item.media_type === 'movie' ? item.release_date : item.first_air_date;
      return {
        mediaType: item.media_type,
        id: item.id,
        title: titleOf(item),
        subtitle: date ? date.slice(0, 4) : null,
        imagePath: item.poster_path ?? null,
        available,
      };
    });
  }

  /** Direct TMDB search, plus typo fallbacks on a thin page 1; everything ranked by score. */
  private async find(q: string, page: number) {
    const direct = await this.tmdb.searchMulti(q, page);
    const results = [...direct.results];
    let fuzzy = false;

    if (page === 1 && results.length < MIN_DIRECT_RESULTS) {
      const extra = await Promise.allSettled(
        fallbackQueries(q).map((alt) => this.tmdb.searchMulti(alt, 1)),
      );
      const seen = new Set(results.map(keyOf));
      for (const r of extra) {
        if (r.status !== 'fulfilled') continue; // a failed fallback just adds nothing
        for (const item of r.value.results) {
          if (seen.has(keyOf(item))) continue;
          if (similarity(q, titleOf(item)) < MIN_FUZZY_SIMILARITY) continue;
          seen.add(keyOf(item));
          results.push(item);
          fuzzy = true;
        }
      }
    }

    const [movieIds, tvIds] = await Promise.all([
      this.links.availableIds(
        results.filter((r) => r.media_type === 'movie').map((r) => r.id),
        'movie',
      ),
      this.links.availableIds(
        results.filter((r) => r.media_type === 'tv').map((r) => r.id),
        'tv',
      ),
    ]);
    const ranked: Scored[] = results
      .map((item) => {
        const available =
          (item.media_type === 'movie' && movieIds.has(item.id)) ||
          (item.media_type === 'tv' && tvIds.has(item.id));
        return { item, available, score: score(q, item, available) };
      })
      .sort((a, b) => b.score - a.score);

    return {
      ranked,
      fuzzy,
      totalPages: fuzzy ? 1 : Math.min(direct.total_pages, 20),
    };
  }
}

/** Title match dominates; popularity breaks ties; titles with cloud links get a fixed boost. */
export function score(
  q: string,
  item: TmdbMultiResult,
  available: boolean,
): number {
  const pop = Math.min(1, Math.log10(1 + (item.popularity ?? 0)) / 3);
  return (
    0.6 * similarity(q, titleOf(item)) + 0.25 * pop + (available ? 0.15 : 0)
  );
}
