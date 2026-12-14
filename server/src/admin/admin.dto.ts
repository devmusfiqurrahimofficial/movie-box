import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { ARCHIVE_ID, MAX_IMPORT } from '../archive/archive-match';
import { MAX_URL_LENGTH } from '../links/link-policy';
import {
  MEDIA_TYPES,
  type MediaType,
} from '../database/schemas/movie-link.schema';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;
const toBool = ({ value }: { value: unknown }): unknown =>
  value === 'true' ? true : value === 'false' ? false : value;

export const MAX_LINKS_PER_TITLE = 20;
export const MAX_IMPORT_ITEMS = 500;

export class CloudLinkDto {
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  label!: string;

  // Scheme / host rules live in link-policy.ts (they need the env allowlist).
  @Transform(trim)
  @IsString()
  @MaxLength(MAX_URL_LENGTH)
  url!: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @Matches(/^[\w .+-]{1,20}$/, {
    message: 'quality: letters, digits, space, . + - (max 20)',
  })
  quality?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @Matches(/^\d+(\.\d+)? ?(KB|MB|GB|TB)$/i, {
    message: 'size must look like "1.4 GB"',
  })
  size?: string;
}

export class MediaTypeQueryDto {
  @IsOptional()
  @IsIn(MEDIA_TYPES)
  mediaType: MediaType = 'movie';
}

export class UpsertLinksDto extends MediaTypeQueryDto {
  @IsArray()
  @ArrayMaxSize(MAX_LINKS_PER_TITLE)
  @ValidateNested({ each: true })
  @Type(() => CloudLinkDto)
  links!: CloudLinkDto[];

  @IsOptional()
  @IsBoolean()
  published?: boolean;
}

export class PublishDto {
  @IsBoolean()
  published!: boolean;
}

export class ImportItemDto extends UpsertLinksDto {
  @IsInt()
  @Min(1)
  tmdbId!: number;
}

export class ImportDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_IMPORT_ITEMS)
  @ValidateNested({ each: true })
  @Type(() => ImportItemDto)
  items!: ImportItemDto[];
}

export class ListLinksQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  page = 1;

  @IsOptional()
  @Transform(toBool)
  @IsBoolean()
  published?: boolean;

  @IsOptional()
  @IsIn(MEDIA_TYPES)
  mediaType?: MediaType;
}

export class ArchiveImportDto {
  /** How many of the most-downloaded openly licensed Internet Archive feature films to check (default: all). */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_IMPORT)
  limit = MAX_IMPORT;
}

export class ArchiveVideoDto {
  /** Internet Archive identifier, e.g. "his_girl_friday" (the part after archive.org/details/). */
  @IsString()
  @Matches(ARCHIVE_ID, {
    message: 'archiveId must be an Internet Archive identifier',
  })
  archiveId!: string;
}
