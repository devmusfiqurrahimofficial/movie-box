import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AdminRoleGuard, JwtAuthGuard } from './guards';

@Module({
  imports: [JwtModule.register({})], // secrets passed per call: access and refresh differ
  controllers: [AuthController],
  providers: [AuthService, JwtAuthGuard, AdminRoleGuard],
  exports: [AuthService, JwtAuthGuard, AdminRoleGuard],
})
export class AuthModule {}
