import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthController } from './auth.controller';
import { AuthRepository } from './auth.repository';
import { AuthService } from './auth.service';
import { ConfiguredSmsProvider } from './sms/configured-sms.provider';
import { SMS_PROVIDER_TOKEN } from './sms/sms-provider.interface';
import { JwtStrategy } from './strategies/jwt.strategy';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>('jwt.secret'),
        signOptions: {
          expiresIn: configService.get<string>('jwt.accessExpiresIn') || '1h',
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthRepository,
    AuthService,
    JwtStrategy,
    ConfiguredSmsProvider,
    {
      provide: SMS_PROVIDER_TOKEN,
      useExisting: ConfiguredSmsProvider,
    },
  ],
  exports: [AuthService, AuthRepository, JwtModule, SMS_PROVIDER_TOKEN],
})
export class AuthModule {}
