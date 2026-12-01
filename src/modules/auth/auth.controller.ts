import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { withMessage } from '../../common/interfaces/api-response.interface';
import { AuthService } from './auth.service';
import {
  LogoutDto,
  RefreshTokenDto,
  ResendOtpDto,
  SendOtpDto,
  VerifyOtpDto,
} from './dto/auth.dto';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('send-otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send 4-digit OTP for signup or login' })
  async sendOtp(@Body() dto: SendOtpDto, @Req() req: Request) {
    const data = await this.authService.sendOtp(dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    return withMessage(data, 'OTP sent successfully');
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('resend-otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resend 4-digit OTP after cooldown' })
  async resendOtp(@Body() dto: ResendOtpDto, @Req() req: Request) {
    const data = await this.authService.resendOtp(dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    return withMessage(data, 'OTP resent successfully');
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('verify-otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify 4-digit OTP and issue access/refresh tokens' })
  async verifyOtp(@Body() dto: VerifyOtpDto, @Req() req: Request) {
    return this.authService.verifyOtp(dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate refresh token and issue new access token' })
  async refresh(@Body() dto: RefreshTokenDto, @Req() req: Request) {
    return this.authService.refreshTokens(dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  @ApiBearerAuth()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke current or all user sessions' })
  async logout(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: LogoutDto,
    @Req() req: Request,
  ) {
    const data = await this.authService.logout(user.id, user.sessionId, dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    return withMessage(data, 'Logged out successfully');
  }

  @ApiBearerAuth()
  @Get('session')
  @ApiOperation({ summary: 'Get current authenticated session and onboarding nextStep' })
  async getSession(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.getSession(user.id, user.sessionId);
  }
}
