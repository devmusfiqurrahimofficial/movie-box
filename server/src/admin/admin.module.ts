import { Module } from '@nestjs/common';
import { ArchiveModule } from '../archive/archive.module';
import { AuthModule } from '../auth/auth.module';
import { TmdbModule } from '../tmdb/tmdb.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

@Module({
  imports: [AuthModule, TmdbModule, ArchiveModule],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
