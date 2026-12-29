import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { pool, withTransaction } from '../config/db.js';
import { env } from '../config/env.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { ensureSaasReady, computeSubscriptionState } from '../services/saasInit.js';
import { sendSuccess, sendError } from '../utils/response.js';
import { sendEmailOtp } from '../services/emailService.js';

const router = express.Router();

const normalizeMobile = (val) => {
  const digits = String(val || '').replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
};

const getTodaySqlDate = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const maskEmail = (email) => {
  const str = String(email || '').trim();
  const atIdx = str.indexOf('@');
  if (atIdx <= 1) return str;
  return `${str.slice(0, 2)}${'*'.repeat(Math.max(2, atIdx - 2))}${str.slice(atIdx)}`;
};

// In-memory 5-minute Email OTP stores (Password Reset & New Shop Sign Up)
const emailOtpStore = new Map();
const signupOtpStore = new Map();

const generateSixDigitOtp = () => String(Math.floor(100000 + Math.random() * 900000));

let securityTableReady = false;
async function ensureSecurityTable() {
  if (securityTableReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS password_reset_security (
      employee_id VARCHAR(40) PRIMARY KEY,
      failed_current_attempts INT NOT NULL DEFAULT 0,
      otp_date DATE NULL,
      daily_email_otp_count INT NOT NULL DEFAULT 0,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB
  `);
  securityTableReady = true;
}

const formatSqlDate = (val) => {
  if (!val) return null;
  if (val instanceof Date) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(val).slice(0, 10);
};

async function getSecurityState(employeeId) {
  await ensureSecurityTable();
  await pool.query('INSERT IGNORE INTO password_reset_security (employee_id) VALUES (?)', [employeeId]);
  const [rows] = await pool.query('SELECT * FROM password_reset_security WHERE employee_id = ?', [employeeId]);
  const row = rows[0] || { failed_current_attempts: 0, otp_date: null, daily_email_otp_count: 0 };
  const todayStr = getTodaySqlDate();
  const rowDateStr = formatSqlDate(row.otp_date);
  const usedToday = rowDateStr === todayStr ? Number(row.daily_email_otp_count) || 0 : 0;

  return {
    failedCurrentAttempts: Number(row.failed_current_attempts) || 0,
    usedToday,
    remainingToday: Math.max(0, 3 - usedToday),
    todayStr,
  };
}

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

router.post('/login', async (req, res, next) => {
  try {
    await ensureSaasReady();
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(res, 'Login ID and password are required.', 400);
    }

    const identifier = parsed.data.username.trim().toLowerCase();
    const identifierDigits = normalizeMobile(parsed.data.username);

    const [rows] = await pool.query(
      'SELECT * FROM employees WHERE LOWER(username) = ? OR LOWER(email) = ? OR (? <> "" AND RIGHT(REPLACE(REPLACE(mobile, " ", ""), "+", ""), 10) = ?) LIMIT 1',
      [identifier, identifier, identifierDigits, identifierDigits]
    );

    const emp = rows[0];
    if (!emp) {
      return sendError(res, 'Invalid login ID or password.', 401);
    }
    if (emp.status !== 'Active') {
      return sendError(res, 'This account is inactive. Please contact Admin.', 403);
    }

    const isMatch = await bcrypt.compare(parsed.data.password, emp.password_hash);
    if (!isMatch) {
      return sendError(res, 'Invalid login ID or password.', 401);
    }

    const [permRows] = await pool.query(
      'SELECT permission_key, allowed FROM employee_permissions WHERE employee_id = ?',
      [emp.id]
    );
    const permissions = permRows.filter((p) => Boolean(p.allowed)).map((p) => p.permission_key);

    let shops = [];
    let subscription = {
      status: 'SuperAdmin',
      isExempt: true,
      hasUsedTrial: false,
      canStartTrial: false,
      canBrowseApp: true,
      canPerformActions: true,
      canAccessApp: true,
      planName: 'Software Owner',
    };
    const tenantId = emp.role === 'SuperAdmin' ? null : emp.tenant_id || 'tenant-1';

    if (tenantId) {
      const [shopRows] = await pool.query(
        'SELECT * FROM shops WHERE tenant_id = ? AND status = "Active" ORDER BY is_primary DESC',
        [tenantId]
      );
      shops = shopRows;
      const [[tenant]] = await pool.query('SELECT * FROM tenants WHERE id = ?', [tenantId]);
      let plan = null;
      if (tenant?.current_plan_id) {
        const [[p]] = await pool.query('SELECT * FROM subscription_plans WHERE id = ?', [tenant.current_plan_id]);
        plan = p || null;
      }
      subscription = computeSubscriptionState(tenant, plan);
    }

    const token = jwt.sign(
      { id: emp.id, tenantId, role: emp.role, assignedShopId: emp.assigned_shop_id },
      env.jwtSecret,
      { expiresIn: env.jwtExpiresIn }
    );

    return sendSuccess(
      res,
      {
        token,
        user: {
          id: emp.id,
          tenantId,
          name: emp.name,
          mobile: emp.mobile,
          phone: emp.mobile,
          email: emp.email,
          username: emp.username,
          role: emp.role,
          assignedShopId: emp.assigned_shop_id,
          avatarUrl: emp.avatar_url || '',
          permissions,
          subscription,
        },
        shops,
        subscription,
      },
      'Logged in successfully'
    );
  } catch (err) {
    next(err);
  }
});

async function validateSignupInput(body) {
  const {
    businessName = '',
    ownerName = '',
    mobile = '',
    email = '',
    username = '',
    password = '',
  } = body || {};

  const cleanEmail = String(email).trim().toLowerCase();
  const mobileDigits = normalizeMobile(mobile);
  const cleanUser = String(username).trim().toLowerCase() || mobileDigits;

  if (!businessName.trim() || !ownerName.trim()) {
    return { error: 'Business name and owner name are required.', status: 400 };
  }
  if (!mobileDigits || mobileDigits.length < 10) {
    return { error: 'Valid 10-digit mobile number is required.', status: 400 };
  }
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { error: 'Valid email address is required.', status: 400 };
  }
  if (!password || String(password).length < 4) {
    return { error: 'Password (min 4 characters) is required.', status: 400 };
  }

  const [existingUser] = await pool.query('SELECT id FROM employees WHERE LOWER(username) = ? LIMIT 1', [cleanUser]);
  if (existingUser[0]) {
    return { error: `Login username "${cleanUser}" is already taken. Try another or sign in.`, status: 409 };
  }

  const [existingEmail] = await pool.query(
    `SELECT id FROM tenants WHERE LOWER(email) = ?
     UNION SELECT id FROM employees WHERE LOWER(email) = ? LIMIT 1`,
    [cleanEmail, cleanEmail]
  );
  if (existingEmail[0]) {
    return { error: 'This email is already registered. Please sign in instead.', status: 409 };
  }

  const [existingMobile] = await pool.query(
    `SELECT id FROM tenants WHERE RIGHT(REPLACE(REPLACE(mobile, ' ', ''), '+', ''), 10) = ?
     UNION SELECT id FROM employees WHERE RIGHT(REPLACE(REPLACE(mobile, ' ', ''), '+', ''), 10) = ? LIMIT 1`,
    [mobileDigits, mobileDigits]
  );
  if (existingMobile[0]) {
    return { error: 'This mobile number is already registered. Please sign in instead.', status: 409 };
  }

  return { cleanEmail, mobileDigits, cleanUser };
}

// Step 1 of Shop Sign Up: Validate details & send 6-digit Email OTP
router.post('/request-signup-otp', async (req, res, next) => {
  try {
    await ensureSaasReady();
    const check = await validateSignupInput(req.body);
    if (check.error) {
      return sendError(res, check.error, check.status);
    }

    const otp = generateSixDigitOtp();
    const ownerName = req.body.ownerName.trim();
    signupOtpStore.set(check.cleanEmail, {
      otp,
      email: check.cleanEmail,
      mobileDigits: check.mobileDigits,
      cleanUser: check.cleanUser,
      expiresAt: Date.now() + 5 * 60 * 1000,
    });

    try {
      await sendEmailOtp(check.cleanEmail, otp, ownerName, 'signup');
    } catch (mailErr) {
      signupOtpStore.delete(check.cleanEmail);
      return next(mailErr);
    }

    const masked = maskEmail(check.cleanEmail);
    return sendSuccess(
      res,
      { otpSent: true, maskedEmail: masked, expiresInSeconds: 300 },
      `6-digit verification OTP sent to ${masked}`
    );
  } catch (err) {
    next(err);
  }
});

// Step 2 of Shop Sign Up: Verify Email OTP & register new Shop Owner (Browse-Only Dashboard -> Activate Trial / Buy Plan inside app)
router.post('/register-shop', async (req, res, next) => {
  try {
    await ensureSaasReady();
    const {
      businessName,
      ownerName,
      city = '',
      shopName,
      password,
      otp = '',
    } = req.body;

    const check = await validateSignupInput(req.body);
    if (check.error) {
      return sendError(res, check.error, check.status);
    }

    const { cleanEmail, mobileDigits, cleanUser } = check;
    const cleanOtp = String(otp || '').trim();
    if (cleanOtp.length !== 6) {
      return sendError(res, 'Please enter the 6-digit Email OTP first.', 400);
    }

    const otpEntry = signupOtpStore.get(cleanEmail);
    if (!otpEntry) {
      return sendError(res, 'No active Sign Up OTP found. Click "Verify with Email OTP" first.', 400);
    }
    if (Date.now() > otpEntry.expiresAt) {
      signupOtpStore.delete(cleanEmail);
      return sendError(res, 'Sign Up OTP expired. Please request a new OTP.', 400);
    }
    if (otpEntry.otp !== cleanOtp) {
      return sendError(res, 'Invalid 6-digit OTP. Please check your email and try again.', 400);
    }
    signupOtpStore.delete(cleanEmail);

    const ts = Date.now();
    const tenantId = `tenant-${ts}`;
    const shopId = `shop-${ts}`;
    const empId = `emp-${ts}`;
    const passHash = await bcrypt.hash(String(password), 10);

    await withTransaction(async (conn) => {
      await conn.query(
        `INSERT INTO tenants (id, business_name, owner_name, mobile, email, city, is_exempt, has_used_trial, subscription_status, trial_starts_at, trial_ends_at, notes)
         VALUES (?, ?, ?, ?, ?, ?, FALSE, FALSE, 'PendingTrial', NULL, NULL, 'Self-registered via Email OTP — Browse-Only until Trial or Plan activation')`,
        [tenantId, businessName.trim(), ownerName.trim(), mobileDigits, cleanEmail, city.trim()]
      );

      await conn.query(
        `INSERT INTO shops (id, tenant_id, code, name, city, phone, email, is_primary, status)
         VALUES (?, ?, 'SHOP-A', ?, ?, ?, ?, TRUE, 'Active')`,
        [shopId, tenantId, (shopName || `${businessName.trim()} (Main)`).trim(), city.trim(), mobileDigits, cleanEmail]
      );

      await conn.query(
        `INSERT INTO categories (id, tenant_id, name, description) VALUES
         (?, ?, 'Displays & Folders', 'Mobile displays & touch'),
         (?, ?, 'Batteries & Charging', 'Batteries & charging flex'),
         (?, ?, 'Chargers & Cables', 'Adapters & data cables'),
         (?, ?, 'Tempered Glass & Covers', 'Screen protection')`,
        [`cat-${ts}-1`, tenantId, `cat-${ts}-2`, tenantId, `cat-${ts}-3`, tenantId, `cat-${ts}-4`, tenantId]
      );

      await conn.query(
        `INSERT INTO units (id, tenant_id, name, short_name, precision_digits) VALUES
         (?, ?, 'Pieces', 'Pcs', 0),
         (?, ?, 'Box', 'Box', 0)`,
        [`unit-${ts}-1`, tenantId, `unit-${ts}-2`, tenantId]
      );

      await conn.query(
        `INSERT INTO employees (id, tenant_id, name, mobile, email, username, password_hash, role, assigned_shop_id, status, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'Admin', ?, 'Active', 'Self-Registered Shop Owner')`,
        [empId, tenantId, ownerName.trim(), mobileDigits, cleanEmail, cleanUser, passHash, shopId]
      );
    });

    const [shopRows] = await pool.query('SELECT * FROM shops WHERE id = ?', [shopId]);
    const [[tenant]] = await pool.query('SELECT * FROM tenants WHERE id = ?', [tenantId]);
    const subscription = computeSubscriptionState(tenant, null);

    const token = jwt.sign(
      { id: empId, tenantId, role: 'Admin', assignedShopId: shopId },
      env.jwtSecret,
      { expiresIn: env.jwtExpiresIn }
    );

    return sendSuccess(
      res,
      {
        token,
        user: {
          id: empId,
          tenantId,
          name: ownerName.trim(),
          mobile: mobileDigits,
          phone: mobileDigits,
          email: cleanEmail,
          username: cleanUser,
          role: 'Admin',
          assignedShopId: shopId,
          avatarUrl: '',
          permissions: [],
          subscription,
        },
        shops: shopRows,
        subscription,
      },
      'Email verified & account created! Welcome to your Dashboard.',
      201
    );
  } catch (err) {
    next(err);
  }
});

router.get('/me', authenticate, async (req, res) => {
  return sendSuccess(res, req.user);
});

router.patch('/profile', authenticate, async (req, res, next) => {
  try {
    const { name, mobile, email, avatarUrl } = req.body;
    if (!name || !String(name).trim()) {
      return sendError(res, 'Name cannot be empty.', 400);
    }
    await pool.query(
      'UPDATE employees SET name = ?, mobile = ?, email = ?, avatar_url = COALESCE(?, avatar_url) WHERE id = ?',
      [String(name).trim(), mobile || '', email || '', avatarUrl !== undefined ? avatarUrl : null, req.user.id]
    );
    return sendSuccess(
      res,
      {
        ...req.user,
        name: String(name).trim(),
        mobile: mobile || '',
        phone: mobile || '',
        email: email || '',
        avatarUrl: avatarUrl !== undefined ? avatarUrl : req.user.avatarUrl || '',
      },
      'Profile updated successfully'
    );
  } catch (err) {
    next(err);
  }
});

// Current password attempt + Daily Email OTP limit status for logged-in user
router.get('/password-security-status', authenticate, async (req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT id, email FROM employees WHERE id = ?', [req.user.id]);
    const emp = rows[0];
    if (!emp) return sendError(res, 'User not found.', 404);

    const sec = await getSecurityState(emp.id);
    return sendSuccess(res, {
      failedCurrentAttempts: sec.failedCurrentAttempts,
      remainingCurrentAttempts: Math.max(0, 3 - sec.failedCurrentAttempts),
      lockedToEmailOtp: sec.failedCurrentAttempts >= 3,
      dailyEmailOtpUsed: sec.usedToday,
      dailyEmailOtpRemaining: sec.remainingToday,
      registeredEmail: emp.email || '',
      maskedEmail: maskEmail(emp.email),
    });
  } catch (err) {
    next(err);
  }
});

// Step 1 (Profile): Verify Current Password (3 wrong tries -> locks to Email OTP)
router.post('/verify-current-password', authenticate, async (req, res, next) => {
  try {
    const currentPassword = String(req.body?.currentPassword || '');
    if (!currentPassword) {
      return sendError(res, 'Please enter your current password.', 400);
    }

    const [rows] = await pool.query('SELECT id, email, password_hash FROM employees WHERE id = ?', [req.user.id]);
    const emp = rows[0];
    if (!emp) return sendError(res, 'User not found.', 404);

    const sec = await getSecurityState(emp.id);
    if (sec.failedCurrentAttempts >= 3) {
      return res.status(423).json({
        success: false,
        message: '3 wrong current password attempts reached. Please verify via Email OTP.',
        data: {
          lockedToEmailOtp: true,
          failedAttempts: 3,
          remainingAttempts: 0,
          maskedEmail: maskEmail(emp.email),
          dailyEmailOtpRemaining: sec.remainingToday,
        },
      });
    }

    const ok = await bcrypt.compare(currentPassword, emp.password_hash);
    if (!ok) {
      const nextFail = sec.failedCurrentAttempts + 1;
      await pool.query('UPDATE password_reset_security SET failed_current_attempts = ? WHERE employee_id = ?', [
        nextFail,
        emp.id,
      ]);
      const remaining = Math.max(0, 3 - nextFail);
      const lockedToEmailOtp = nextFail >= 3;
      return res.status(400).json({
        success: false,
        message: lockedToEmailOtp
          ? 'Current password incorrect (3/3 attempts used). Please verify using Email OTP.'
          : `Current password is incorrect. ${remaining} attempt${remaining === 1 ? '' : 's'} left before Email OTP is required.`,
        data: {
          lockedToEmailOtp,
          failedAttempts: nextFail,
          remainingAttempts: remaining,
          maskedEmail: maskEmail(emp.email),
          dailyEmailOtpRemaining: sec.remainingToday,
        },
      });
    }

    await pool.query('UPDATE password_reset_security SET failed_current_attempts = 0 WHERE employee_id = ?', [emp.id]);
    const resetToken = jwt.sign(
      { empId: emp.id, purpose: 'pwd_change_verified' },
      env.jwtSecret,
      { expiresIn: '10m' }
    );
    return sendSuccess(res, { verified: true, resetToken }, 'Current password verified! Enter your new password.');
  } catch (err) {
    next(err);
  }
});

// Fallback / Forgot Password Step A: Request Free Email OTP (Max 3 per day!)
router.post('/request-email-otp', async (req, res, next) => {
  try {
    const enteredEmail = String(req.body?.email || '').trim().toLowerCase();
    const authHeader = req.headers.authorization;
    let requesterId = null;
    if (authHeader?.startsWith('Bearer ')) {
      try {
        const decoded = jwt.verify(authHeader.slice(7), env.jwtSecret);
        requesterId = decoded.id;
      } catch {
        // Unauthenticated Forgot Password flow
      }
    }

    let emp = null;
    if (requesterId) {
      const [rows] = await pool.query('SELECT id, name, username, email, status FROM employees WHERE id = ? LIMIT 1', [
        requesterId,
      ]);
      emp = rows[0];
      if (!emp) return sendError(res, 'Account not found.', 404);
      if (!emp.email) {
        return sendError(res, 'No registered email address on this account. Ask Admin to add your email.', 400);
      }
      if (enteredEmail && emp.email.toLowerCase() !== enteredEmail) {
        return sendError(res, 'Entered email does not match your registered email address.', 400);
      }
    } else {
      if (!enteredEmail || !enteredEmail.includes('@')) {
        return sendError(res, 'Please enter your valid registered email address.', 400);
      }
      const [rows] = await pool.query(
        'SELECT id, name, username, email, status FROM employees WHERE LOWER(email) = ? LIMIT 1',
        [enteredEmail]
      );
      emp = rows[0];
      if (!emp) {
        return sendError(res, 'No active Admin or Staff account is registered with this email address.', 404);
      }
    }

    if (emp.status !== 'Active') {
      return sendError(res, 'Account is inactive. Please contact Admin.', 403);
    }

    const sec = await getSecurityState(emp.id);
    if (sec.usedToday >= 3) {
      return res.status(429).json({
        success: false,
        message: 'Daily limit reached: Ek din me sirf 3 baar hi Email OTP bhej sakte hain. Kal dobara try karein.',
        data: { dailyLimitReached: true, usedToday: 3, remainingToday: 0 },
      });
    }

    const otp = generateSixDigitOtp();
    emailOtpStore.set(emp.id, {
      otp,
      email: emp.email.toLowerCase(),
      name: emp.name,
      username: emp.username,
      expiresAt: Date.now() + 5 * 60 * 1000,
    });

    try {
      await sendEmailOtp(emp.email, otp, emp.name);
    } catch (mailErr) {
      emailOtpStore.delete(emp.id);
      return next(mailErr);
    }

    const nextCount = sec.usedToday + 1;
    await pool.query(
      'UPDATE password_reset_security SET otp_date = ?, daily_email_otp_count = ? WHERE employee_id = ?',
      [sec.todayStr, nextCount, emp.id]
    );

    const masked = maskEmail(emp.email);
    return sendSuccess(
      res,
      {
        otpSent: true,
        maskedEmail: masked,
        usedToday: nextCount,
        remainingToday: Math.max(0, 3 - nextCount),
        expiresInSeconds: 300,
      },
      `6-digit OTP sent to ${masked} (${Math.max(0, 3 - nextCount)} Email OTPs remaining today)`
    );
  } catch (err) {
    next(err);
  }
});

// Fallback / Forgot Password Step B: Verify 6-digit Email OTP & issue resetToken
router.post('/verify-email-otp', async (req, res, next) => {
  try {
    const enteredEmail = String(req.body?.email || '').trim().toLowerCase();
    const enteredOtp = String(req.body?.otp || '').trim();
    if (enteredOtp.length !== 6) {
      return sendError(res, 'Please enter the 6-digit Email OTP.', 400);
    }

    const authHeader = req.headers.authorization;
    let empId = null;
    if (authHeader?.startsWith('Bearer ')) {
      try {
        empId = jwt.verify(authHeader.slice(7), env.jwtSecret).id;
      } catch {
        // fallback lookup by email
      }
    }

    if (!empId) {
      if (!enteredEmail) {
        return sendError(res, 'Registered email is required to verify OTP.', 400);
      }
      const [rows] = await pool.query('SELECT id FROM employees WHERE LOWER(email) = ? LIMIT 1', [enteredEmail]);
      empId = rows[0]?.id || null;
    }

    const entry = empId ? emailOtpStore.get(empId) : null;
    if (!entry) {
      return sendError(res, 'No active Email OTP found. Please request a new Email OTP.', 400);
    }
    if (Date.now() > entry.expiresAt) {
      emailOtpStore.delete(empId);
      return sendError(res, 'Email OTP expired. Please request a new OTP.', 400);
    }
    if (entry.otp !== enteredOtp) {
      return sendError(res, 'Invalid Email OTP. Please check your inbox and try again.', 400);
    }

    emailOtpStore.delete(empId);
    const resetToken = jwt.sign(
      { empId, email: entry.email, purpose: 'pwd_change_verified' },
      env.jwtSecret,
      { expiresIn: '10m' }
    );

    return sendSuccess(
      res,
      { verified: true, resetToken, username: entry.username, name: entry.name },
      'Email OTP verified! Set your new password.'
    );
  } catch (err) {
    next(err);
  }
});

router.post('/change-password', authenticate, async (req, res, next) => {
  try {
    const { resetToken, newPassword } = req.body;
    if (!newPassword || String(newPassword).trim().length < 4) {
      return sendError(res, 'New password must be at least 4 characters.', 400);
    }
    if (!resetToken) {
      return sendError(res, 'Please verify your current password or Email OTP first.', 400);
    }

    let decoded;
    try {
      decoded = jwt.verify(resetToken, env.jwtSecret);
    } catch {
      return sendError(res, 'Verification expired. Please verify again.', 401);
    }
    if (decoded.purpose !== 'pwd_change_verified' || decoded.empId !== req.user.id) {
      return sendError(res, 'Invalid verification token for this account.', 403);
    }

    const nextHash = await bcrypt.hash(String(newPassword).trim(), 10);
    await pool.query('UPDATE employees SET password_hash = ? WHERE id = ?', [nextHash, req.user.id]);
    await ensureSecurityTable();
    await pool.query(
      'INSERT INTO password_reset_security (employee_id, failed_current_attempts) VALUES (?, 0) ON DUPLICATE KEY UPDATE failed_current_attempts = 0',
      [req.user.id]
    );
    return sendSuccess(res, null, 'Password updated successfully');
  } catch (err) {
    next(err);
  }
});

// Reset password after Email OTP verification (Login Forgot Password flow)
router.post('/reset-by-email', async (req, res, next) => {
  try {
    const { resetToken, newPassword } = req.body;
    if (!resetToken) {
      return sendError(res, 'Email OTP verification is required before resetting your password.', 400);
    }
    if (!newPassword || String(newPassword).trim().length < 4) {
      return sendError(res, 'New password must be at least 4 characters.', 400);
    }

    let decoded;
    try {
      decoded = jwt.verify(resetToken, env.jwtSecret);
    } catch {
      return sendError(res, 'OTP verification expired. Please request a new Email OTP.', 401);
    }
    if (decoded.purpose !== 'pwd_change_verified') {
      return sendError(res, 'Invalid OTP verification token.', 403);
    }

    const [rows] = await pool.query(
      'SELECT id, name, username, status FROM employees WHERE id = ? LIMIT 1',
      [decoded.empId]
    );
    const emp = rows[0];
    if (!emp) {
      return sendError(res, 'No active employee or admin account found.', 404);
    }
    if (emp.status !== 'Active') {
      return sendError(res, 'Account is inactive. Contact administrator.', 403);
    }

    const nextHash = await bcrypt.hash(String(newPassword).trim(), 10);
    await pool.query('UPDATE employees SET password_hash = ? WHERE id = ?', [nextHash, emp.id]);
    await ensureSecurityTable();
    await pool.query(
      'INSERT INTO password_reset_security (employee_id, failed_current_attempts) VALUES (?, 0) ON DUPLICATE KEY UPDATE failed_current_attempts = 0',
      [emp.id]
    );

    return sendSuccess(
      res,
      { username: emp.username, name: emp.name },
      `Password reset successful for ${emp.name} (${emp.username}). You can now sign in.`
    );
  } catch (err) {
    next(err);
  }
});

export default router;
