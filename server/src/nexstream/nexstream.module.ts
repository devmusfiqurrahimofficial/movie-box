import { Module } from '@nestjs/common';
import { NexStreamService } from './nexstream.service';

@Module({
  providers: [NexStreamService],
  exports: [NexStreamService],
})
export class NexStreamModule {}
