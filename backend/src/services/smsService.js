import { env } from '../config/env.js';

/**
 * Sends a real 6-digit SMS OTP to an Indian 10-digit mobile number using
 * the configured provider in backend/.env (Fast2SMS, MSG91, or Twilio).
 */
export async function sendRealSmsOtp(tenDigitMobile, otp) {
  const { sms } = env;

  const activeProvider =
    sms.provider ||
    (sms.fast2smsApiKey
      ? 'fast2sms'
      : sms.msg91AuthKey && sms.msg91TemplateId
      ? 'msg91'
      : sms.twilioAccountSid && sms.twilioAuthToken && sms.twilioFromNumber
      ? 'twilio'
      : '');

  if (!activeProvider) {
    const err = new Error(
      'SMS Gateway API key configured nahi hai. Asli mobile OTP bhejne ke liye backend/.env me FAST2SMS_API_KEY (ya MSG91 / Twilio credentials) add karein.'
    );
    err.statusCode = 503;
    throw err;
  }

  if (activeProvider === 'fast2sms') {
    if (!sms.fast2smsApiKey) {
      const err = new Error('FAST2SMS_API_KEY missing in backend/.env');
      err.statusCode = 503;
      throw err;
    }
    const resp = await fetch('https://www.fast2sms.com/dev/bulkV2', {
      method: 'POST',
      headers: {
        authorization: sms.fast2smsApiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        route: 'otp',
        variables_values: otp,
        numbers: tenDigitMobile,
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || data.return === false) {
      const err = new Error(data.message?.[0] || data.message || 'Fast2SMS OTP delivery failed.');
      err.statusCode = 502;
      throw err;
    }
    return { provider: 'fast2sms' };
  }

  if (activeProvider === 'msg91') {
    if (!sms.msg91AuthKey || !sms.msg91TemplateId) {
      const err = new Error('MSG91_AUTH_KEY or MSG91_TEMPLATE_ID missing in backend/.env');
      err.statusCode = 503;
      throw err;
    }
    const resp = await fetch(
      `https://control.msg91.com/api/v5/otp?template_id=${encodeURIComponent(
        sms.msg91TemplateId
      )}&mobile=91${tenDigitMobile}&otp=${otp}`,
      {
        method: 'POST',
        headers: {
          authkey: sms.msg91AuthKey,
          'Content-Type': 'application/json',
        },
      }
    );
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || data.type === 'error') {
      const err = new Error(data.message || 'MSG91 OTP delivery failed.');
      err.statusCode = 502;
      throw err;
    }
    return { provider: 'msg91' };
  }

  if (activeProvider === 'twilio') {
    if (!sms.twilioAccountSid || !sms.twilioAuthToken || !sms.twilioFromNumber) {
      const err = new Error('Twilio credentials missing in backend/.env');
      err.statusCode = 503;
      throw err;
    }
    const creds = Buffer.from(`${sms.twilioAccountSid}:${sms.twilioAuthToken}`).toString('base64');
    const body = new URLSearchParams({
      To: `+91${tenDigitMobile}`,
      From: sms.twilioFromNumber,
      Body: `Your Vyaparix verification OTP is ${otp}. Valid for 5 minutes.`,
    });
    const resp = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${sms.twilioAccountSid}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${creds}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      }
    );
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const err = new Error(data.message || 'Twilio OTP delivery failed.');
      err.statusCode = 502;
      throw err;
    }
    return { provider: 'twilio' };
  }

  const err = new Error(`Unsupported SMS_PROVIDER: ${activeProvider}`);
  err.statusCode = 500;
  throw err;
}
