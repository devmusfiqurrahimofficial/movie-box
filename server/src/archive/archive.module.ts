import { Module } from '@nestjs/common';
import { TmdbModule } from '../tmdb/tmdb.module';
import { ArchiveService } from './archive.service';

@Module({
  imports: [TmdbModule],
  providers: [ArchiveService],
  exports: [ArchiveService],
})
export class ArchiveModule {}
