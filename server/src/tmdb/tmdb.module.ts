import { CacheModule } from '@nestjs/cache-manager';
import { Module } from '@nestjs/common';
import { CacheableMemory } from 'cacheable';
import { Keyv } from 'keyv';
import { TmdbService } from './tmdb.service';

@Module({
  imports: [
    CacheModule.register({
      // Bounded LRU so unique search/discover keys can't grow memory without limit.
      // shortcut: per-process cache; switch to a Redis Keyv store when running >1 instance.
      stores: [new Keyv({ store: new CacheableMemory({ lruSize: 2000 }) })],
    }),
  ],
  providers: [TmdbService],
  exports: [TmdbService],
})
export class TmdbModule {}
