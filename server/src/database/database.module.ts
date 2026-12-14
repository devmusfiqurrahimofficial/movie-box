import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import mongoose from 'mongoose';
import type { Env } from '../config/env';
import { FreeVideo, FreeVideoSchema } from './schemas/free-video.schema';
import { MovieLink, MovieLinkSchema } from './schemas/movie-link.schema';
import {
  RefreshToken,
  RefreshTokenSchema,
} from './schemas/refresh-token.schema';
import { ViewStat, ViewStatSchema } from './schemas/view-stat.schema';

// Defense in depth against operator injection: any `$`-key object in a filter is
// wrapped in $eq unless explicitly marked with mongoose.trusted().
mongoose.set('sanitizeFilter', true);
mongoose.set('strictQuery', true);

@Global()
@Module({
  imports: [
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        uri: config.get('MONGODB_URI', { infer: true }),
        serverSelectionTimeoutMS: 5_000,
      }),
    }),
    MongooseModule.forFeature([
      { name: MovieLink.name, schema: MovieLinkSchema },
      { name: RefreshToken.name, schema: RefreshTokenSchema },
      { name: ViewStat.name, schema: ViewStatSchema },
      { name: FreeVideo.name, schema: FreeVideoSchema },
    ]),
  ],
  exports: [MongooseModule],
})
export class DatabaseModule {}
