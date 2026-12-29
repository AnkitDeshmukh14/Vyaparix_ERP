import dotenv from 'dotenv';

dotenv.config();

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME || 'vyaparix_erp',
  },
  jwtSecret: process.env.JWT_SECRET || 'vyaparix_dev_secret',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  sms: {
    provider: (process.env.SMS_PROVIDER || '').trim().toLowerCase(), // 'fast2sms' | 'msg91' | 'twilio'
    fast2smsApiKey: (process.env.FAST2SMS_API_KEY || '').trim(),
    msg91AuthKey: (process.env.MSG91_AUTH_KEY || '').trim(),
    msg91TemplateId: (process.env.MSG91_TEMPLATE_ID || '').trim(),
    twilioAccountSid: (process.env.TWILIO_ACCOUNT_SID || '').trim(),
    twilioAuthToken: (process.env.TWILIO_AUTH_TOKEN || '').trim(),
    twilioFromNumber: (process.env.TWILIO_FROM_NUMBER || '').trim(),
  },
  email: {
    host: (process.env.SMTP_HOST || 'smtp.gmail.com').trim(),
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    user: (process.env.SMTP_USER || '').trim(),
    pass: (process.env.SMTP_PASS || '').replace(/\s+/g, ''),
    from: (process.env.SMTP_FROM || process.env.SMTP_USER || '').trim(),
  },
  razorpay: {
    keyId: (process.env.RAZORPAY_KEY_ID || '').trim(),
    keySecret: (process.env.RAZORPAY_KEY_SECRET || '').trim(),
  },
};
