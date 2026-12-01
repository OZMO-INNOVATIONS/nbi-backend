export interface SendSmsOtpPayload {
  phone: string;
  countryCode: string;
  otp: string;
  expiryMinutes: number;
}

export interface SmsProvider {
  sendOtp(payload: SendSmsOtpPayload): Promise<void>;
}

export const SMS_PROVIDER_TOKEN = 'SMS_PROVIDER_TOKEN';
