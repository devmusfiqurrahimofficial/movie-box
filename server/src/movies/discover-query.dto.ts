import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  Matches,
  Max,
  Min,
} from 'class-validator';

export const SORTS = {
  popularity: 'popularity.desc',
  rating: 'vote_average.desc',
  release: 'primary_release_date.desc',
  title: 'title.asc',
} as const;
export type SortKey = keyof typeof SORTS;

const toBool = ({ value }: { value: unknown }): unknown =>
  value === 'true' || value === '1'
    ? true
    : value === 'false' || value === '0'
      ? false
      : value; // anything else fails @IsBoolean → 400

export class DiscoverQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  genre?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1874)
  @Max(2100)
  year?: number;

  /** Minimum rating 0–10. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(10)
  rating?: number;

  /** ISO 639-1 original language, e.g. "en". */
  @IsOptional()
  @Matches(/^[a-z]{2}$/)
  lang?: string;

  @IsOptional()
  @IsIn(Object.keys(SORTS))
  sort: SortKey = 'popularity';

  /** TMDB serves at most 500 pages. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  page = 1;

  /** Only titles released in the last 60 days. */
  @IsOptional()
  @Transform(toBool)
  @IsBoolean()
  new?: boolean;

  /** Only titles free to stream (incl. with ads) in WATCH_REGION. */
  @IsOptional()
  @Transform(toBool)
  @IsBoolean()
  free?: boolean;
}

export class MovieQueryDto {
  /** Country for streaming options; lower case accepted. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toUpperCase() : value,
  )
  @Matches(/^[A-Z]{2}$/, { message: 'region must be a 2-letter country code' })
  region?: string;
}

export class PageQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  page = 1;
}

export class TvQueryDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  season = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  episode = 1;
}
