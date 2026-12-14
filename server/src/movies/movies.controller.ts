import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  DefaultValuePipe,
  Query,
} from '@nestjs/common';
import {
  DiscoverQueryDto,
  MovieQueryDto,
  PageQueryDto,
} from './discover-query.dto';
import { MoviesService } from './movies.service';

@Controller('movies')
export class MoviesController {
  constructor(private readonly movies: MoviesService) {}

  @Get('home')
  home() {
    return this.movies.home();
  }

  @Get('genres')
  genres() {
    return this.movies.genres();
  }

  @Get('discover')
  discover(@Query() query: DiscoverQueryDto) {
    return this.movies.discover(query);
  }

  @Get('watch')
  watch(@Query() { page }: PageQueryDto) {
    return this.movies.watchable(page);
  }

  @Get('tv/:id')
  tvDetails(
    @Param('id', ParseIntPipe) id: number,
    @Query('season', new DefaultValuePipe(1), ParseIntPipe) season: number,
    @Query('episode', new DefaultValuePipe(1), ParseIntPipe) episode: number,
  ) {
    return this.movies.tvDetails(id, season, episode);
  }

  // Declared last so 'home' / 'discover' / 'watch' / 'tv' never hit ParseIntPipe.
  @Get(':id')
  details(
    @Param('id', ParseIntPipe) id: number,
    @Query() { region }: MovieQueryDto,
  ) {
    return this.movies.details(id, region);
  }
}
