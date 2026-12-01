import { Body, Controller, Delete, Get, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { withMessage } from '../../common/interfaces/api-response.interface';
import {
  RequestPhoneChangeDto,
  UpdateProfileDto,
  UpdateSettingsDto,
  VerifyPhoneChangeDto,
} from './dto/users.dto';
import { UsersService } from './users.service';

@ApiTags('User & Settings')
@ApiBearerAuth()
@Controller('user')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('profile')
  @ApiOperation({ summary: 'Get authenticated user profile and followed schools' })
  async getProfile(@CurrentUser() user: AuthenticatedUser) {
    return this.usersService.getProfile(user.id);
  }

  @Put('profile/update')
  @ApiOperation({ summary: 'Update authenticated user profile' })
  async updateProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateProfileDto,
  ) {
    const data = await this.usersService.updateProfile(user.id, dto);
    return withMessage(data, 'Profile updated successfully');
  }

  @Post('phone/request-change')
  @ApiOperation({ summary: 'Request OTP to verify a new mobile number' })
  async requestPhoneChange(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RequestPhoneChangeDto,
  ) {
    const data = await this.usersService.requestPhoneChange(user.id, dto);
    return withMessage(data, 'Verification OTP sent to new phone number');
  }

  @Post('phone/verify-change')
  @ApiOperation({ summary: 'Verify OTP and update user mobile number' })
  async verifyPhoneChange(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: VerifyPhoneChangeDto,
  ) {
    const data = await this.usersService.verifyPhoneChange(user.id, dto);
    return withMessage(data, 'Phone number updated successfully');
  }

  @Get('subscriptions')
  @ApiOperation({ summary: 'Get user followed institutions and class/division configs' })
  async getSubscriptions(@CurrentUser() user: AuthenticatedUser) {
    return this.usersService.getSubscriptions(user.id);
  }

  @Get('settings')
  @ApiOperation({ summary: 'Get user notification, privacy, and security settings' })
  async getSettings(@CurrentUser() user: AuthenticatedUser) {
    return this.usersService.getSettings(user.id);
  }

  @Put('settings')
  @ApiOperation({ summary: 'Update user notification, privacy, and security settings' })
  async updateSettings(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateSettingsDto,
  ) {
    const data = await this.usersService.updateSettings(user.id, dto);
    return withMessage(data, 'Settings updated successfully');
  }

  @Delete('account')
  @ApiOperation({ summary: 'Deactivate and soft-delete the authenticated user account' })
  async deleteAccount(@CurrentUser() user: AuthenticatedUser) {
    const data = await this.usersService.deleteAccount(user.id);
    return withMessage(data, 'Account deactivated successfully');
  }
}
