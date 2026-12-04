import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SendSmsOtpPayload, SmsProvider } from './sms-provider.interface';

@Injectable()
export class ConfiguredSmsProvider implements SmsProvider {
  private readonly logger = new Logger(ConfiguredSmsProvider.name);

  constructor(private readonly configService: ConfigService) {}

  async sendOtp(payload: SendSmsOtpPayload): Promise<void> {
    const provider = this.configService.get<string>('otp.smsProvider') || 'dev';
    const apiKey = this.configService.get<string>('otp.smsApiKey') || '';
    const requireLiveSms = Boolean(
      this.configService.get<boolean>('otp.requireLiveSms'),
    );
    const fullPhone = `${payload.countryCode}${payload.phone}`;

    if (provider === 'msg91') {
      if (apiKey) {
        await this.sendViaMsg91(fullPhone, payload.otp, apiKey);
        return;
      }
      if (requireLiveSms) {
        throw new ServiceUnavailableException({
          code: 'SMS_PROVIDER_NOT_CONFIGURED',
          message: 'MSG91 SMS_PROVIDER_API_KEY is missing.',
        });
      }
    }

    if (provider === 'twilio') {
      const accountSid = this.configService.get<string>('otp.twilioAccountSid') || '';
      const fromNumber = this.configService.get<string>('otp.twilioFromNumber') || '';
      if (apiKey && accountSid && fromNumber) {
        await this.sendViaTwilio(fullPhone, payload.otp, payload.expiryMinutes, apiKey);
        return;
      }
      if (requireLiveSms) {
        throw new ServiceUnavailableException({
          code: 'SMS_PROVIDER_NOT_CONFIGURED',
          message:
            'Twilio credentials (TWILIO_ACCOUNT_SID, SMS_PROVIDER_API_KEY, TWILIO_FROM_NUMBER) are missing.',
        });
      }
    }

    if (requireLiveSms) {
      throw new ServiceUnavailableException({
        code: 'SMS_PROVIDER_NOT_CONFIGURED',
        message: 'A production SMS provider (msg91 or twilio) must be configured.',
      });
    }

    // In sandbox/dev OTP mode (before live SMS gateway is configured), never log raw OTP
    this.logger.log(
      `[SANDBOX OTP] OTP session prepared for ${this.maskPhone(fullPhone)} (expires in ${payload.expiryMinutes}m)`,
    );
  }

  private async sendViaMsg91(
    fullPhone: string,
    otp: string,
    apiKey: string,
  ): Promise<void> {
    if (!apiKey) {
      throw new ServiceUnavailableException({
        code: 'SMS_PROVIDER_NOT_CONFIGURED',
        message: 'MSG91 SMS_PROVIDER_API_KEY is missing.',
      });
    }
    const templateId = this.configService.get<string>('otp.smsTemplateId') || '';
    const senderId = this.configService.get<string>('otp.smsSenderId') || 'NBIND';
    const mobile = fullPhone.replace(/^\+/, '');

    const response = await fetch('https://control.msg91.com/api/v5/otp', {
      method: 'POST',
      headers: {
        authkey: apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        template_id: templateId,
        mobile,
        sender: senderId,
        otp,
      }),
    });

    if (!response.ok) {
      const bodyText = await response.text().catch(() => '');
      this.logger.error(`MSG91 delivery failed (${response.status}): ${bodyText}`);
      throw new ServiceUnavailableException({
        code: 'SMS_DELIVERY_FAILED',
        message: 'Unable to dispatch OTP SMS right now. Please try again.',
      });
    }
  }

  private async sendViaTwilio(
    fullPhone: string,
    otp: string,
    expiryMinutes: number,
    authToken: string,
  ): Promise<void> {
    const accountSid = this.configService.get<string>('otp.twilioAccountSid') || '';
    const fromNumber = this.configService.get<string>('otp.twilioFromNumber') || '';
    if (!accountSid || !authToken || !fromNumber) {
      throw new ServiceUnavailableException({
        code: 'SMS_PROVIDER_NOT_CONFIGURED',
        message: 'Twilio credentials (TWILIO_ACCOUNT_SID, SMS_PROVIDER_API_KEY, TWILIO_FROM_NUMBER) are missing.',
      });
    }

    const params = new URLSearchParams({
      To: fullPhone,
      From: fromNumber,
      Body: `Your Notice Board India verification OTP is ${otp}. Valid for ${expiryMinutes} minutes.`,
    });

    const basicAuth = Buffer.from(`${accountSid}:${authToken}`).toString('base64');
    const response = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
      },
    );

    if (!response.ok) {
      const bodyText = await response.text().catch(() => '');
      this.logger.error(`Twilio delivery failed (${response.status}): ${bodyText}`);
      throw new ServiceUnavailableException({
        code: 'SMS_DELIVERY_FAILED',
        message: 'Unable to dispatch OTP SMS right now. Please try again.',
      });
    }
  }

  private maskPhone(phone: string): string {
    if (phone.length <= 4) return '****';
    return `${phone.slice(0, 3)}****${phone.slice(-3)}`;
  }
}
