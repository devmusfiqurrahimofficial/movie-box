import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ArchiveService } from '../archive/archive.service';
import { AdminOnly } from '../auth/guards';
import {
  ArchiveImportDto,
  ArchiveVideoDto,
  ImportDto,
  ListLinksQueryDto,
  MediaTypeQueryDto,
  PublishDto,
  UpsertLinksDto,
} from './admin.dto';
import { AdminService } from './admin.service';

const TmdbId = () => new ParseIntPipe();

@Controller('admin')
@AdminOnly()
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly archive: ArchiveService,
  ) {}

  /** Start matching openly licensed Internet Archive feature films to TMDB (runs in the background). */
  @Post('archive/import')
  @HttpCode(202)
  importArchive(@Body() { limit }: ArchiveImportDto) {
    return this.archive.startImport(limit);
  }

  @Get('archive/import')
  importArchiveStatus() {
    return this.archive.importStatus();
  }

  @Get('videos/:tmdbId')
  getVideo(@Param('tmdbId', TmdbId()) tmdbId: number) {
    return this.archive.get(tmdbId);
  }

  @Put('videos/:tmdbId')
  setVideo(
    @Param('tmdbId', TmdbId()) tmdbId: number,
    @Body() { archiveId }: ArchiveVideoDto,
  ) {
    return this.archive.setManual(tmdbId, archiveId);
  }

  @Delete('videos/:tmdbId')
  @HttpCode(204)
  removeVideo(@Param('tmdbId', TmdbId()) tmdbId: number) {
    return this.archive.remove(tmdbId);
  }

  @Get('stats')
  stats() {
    return this.admin.stats();
  }

  @Get('links')
  list(@Query() query: ListLinksQueryDto) {
    return this.admin.list(query);
  }

  // Before the :tmdbId routes so "import" is never parsed as an id.
  @Post('links/import')
  import(@Body() { items }: ImportDto) {
    return this.admin.import(items);
  }

  @Get('links/:tmdbId')
  get(
    @Param('tmdbId', TmdbId()) tmdbId: number,
    @Query() { mediaType }: MediaTypeQueryDto,
  ) {
    return this.admin.get(tmdbId, mediaType);
  }

  @Put('links/:tmdbId')
  upsert(
    @Param('tmdbId', TmdbId()) tmdbId: number,
    @Body() dto: UpsertLinksDto,
  ) {
    return this.admin.upsert(tmdbId, dto);
  }

  @Patch('links/:tmdbId/publish')
  publish(
    @Param('tmdbId', TmdbId()) tmdbId: number,
    @Query() { mediaType }: MediaTypeQueryDto,
    @Body() { published }: PublishDto,
  ) {
    return this.admin.setPublished(tmdbId, mediaType, published);
  }

  @Delete('links/:tmdbId')
  @HttpCode(204)
  remove(
    @Param('tmdbId', TmdbId()) tmdbId: number,
    @Query() { mediaType }: MediaTypeQueryDto,
  ) {
    return this.admin.remove(tmdbId, mediaType);
  }
}
