import { Module } from '@nestjs/common';
import { ArchiveModule } from '../archive/archive.module';
import { LinksModule } from '../links/links.module';
import { NexStreamModule } from '../nexstream/nexstream.module';
import { TmdbModule } from '../tmdb/tmdb.module';
import { MoviesController } from './movies.controller';
import { MoviesService } from './movies.service';

@Module({
  imports: [TmdbModule, LinksModule, ArchiveModule, NexStreamModule],
  controllers: [MoviesController],
  providers: [MoviesService],
})
export class MoviesModule {}
