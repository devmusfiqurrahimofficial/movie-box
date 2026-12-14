import { Controller, Get, Query } from '@nestjs/common';
import { SearchQueryDto, SuggestQueryDto } from './search-query.dto';
import { SearchService } from './search.service';

@Controller('search')
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Get()
  search(@Query() { q, page }: SearchQueryDto) {
    return this.searchService.search(q, page);
  }

  @Get('suggest')
  suggest(@Query() { q }: SuggestQueryDto) {
    return this.searchService.suggest(q);
  }
}
