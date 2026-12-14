import { Module } from '@nestjs/common';
import { LinksModule } from '../links/links.module';
import { TmdbModule } from '../tmdb/tmdb.module';
import { SearchController } from './search.controller';
import { SearchService } from './search.service';

@Module({
  imports: [TmdbModule, LinksModule],
  controllers: [SearchController],
  providers: [SearchService],
})
export class SearchModule {}
