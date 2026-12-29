import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

/**
 * Sends a 6-digit verification OTP to the user's registered email using free SMTP
 * (e.g. Gmail + 16-character App Password configured in backend/.env).
 */
export async function sendEmailOtp(toEmail, otp, userName = 'User', purpose = 'password_reset') {
  const { email } = env;

  if (!email.user || !email.pass) {
    const err = new Error(
      'Email SMTP configured nahi hai. Free Email OTP bhejne ke liye backend/.env me SMTP_USER aur SMTP_PASS (Gmail App Password) add karein.'
    );
    err.statusCode = 503;
    throw err;
  }

  const transporter = nodemailer.createTransport({
    host: email.host,
    port: email.port,
    secure: email.secure,
    auth: {
      user: email.user,
      pass: email.pass,
    },
  });

  const isSignup = purpose === 'signup';
  const subject = isSignup
    ? `${otp} is your Vyaparix Shop Sign Up OTP`
    : `${otp} is your Vyaparix Password Verification OTP`;
  const heading = isSignup ? 'Vyaparix Shop Registration Verification' : 'Vyaparix Security Verification';
  const bodyCopy = isSignup
    ? 'Use the following 6-digit One-Time Password (OTP) to verify your email and complete your shop account sign up:'
    : 'Use the following 6-digit One-Time Password (OTP) to verify your account and update your password:';

  await transporter.sendMail({
    from: `"Vyaparix Security" <${email.from || email.user}>`,
    to: toEmail,
    subject,
    text: `Hello ${userName},\n\n${bodyCopy}\n\nOTP: ${otp}\n\nThis OTP is valid for 5 minutes. Do not share it with anyone.`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
        <div style="background: #4f46e5; color: #ffffff; padding: 18px 24px;">
          <h2 style="margin: 0; font-size: 18px;">${heading}</h2>
        </div>
        <div style="padding: 24px; color: #1e293b;">
          <p style="margin-top: 0;">Hello <strong>${userName}</strong>,</p>
          <p>${bodyCopy}</p>
          <div style="margin: 20px 0; padding: 14px; background: #f8fafc; border: 1px dashed #6366f1; border-radius: 8px; text-align: center; font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #312e81;">
            ${otp}
          </div>
          <p style="font-size: 13px; color: #64748b; margin-bottom: 0;">
            This code expires in <strong>5 minutes</strong>. If you did not request this, please ignore this email.
          </p>
        </div>
      </div>
    `,
  });

  return { deliveredTo: toEmail };
}
