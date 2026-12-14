import { Controller, Get } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';

@Controller('health')
export class HealthController {
  @SkipThrottle() // uptime probes must never get 429
  @Get()
  check(): { status: 'ok' } {
    return { status: 'ok' };
  }
}
