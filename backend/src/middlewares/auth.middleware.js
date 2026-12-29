import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { pool } from '../config/db.js';
import { ensureSaasReady, computeSubscriptionState } from '../services/saasInit.js';
import { sendError } from '../utils/response.js';

export const authenticate = async (req, res, next) => {
  try {
    await ensureSaasReady();
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    if (!token) {
      return sendError(res, 'Authentication required. Please log in.', 401);
    }

    const decoded = jwt.verify(token, env.jwtSecret);
    const [rows] = await pool.query(
      'SELECT id, tenant_id, name, mobile, email, username, role, assigned_shop_id, avatar_url, status FROM employees WHERE id = ?',
      [decoded.id]
    );
    const user = rows[0];
    if (!user || user.status !== 'Active') {
      return sendError(res, 'User account is inactive or no longer exists.', 401);
    }

    let subscription = {
      status: 'SuperAdmin',
      isExempt: true,
      hasUsedTrial: false,
      canStartTrial: false,
      canBrowseApp: true,
      canPerformActions: true,
      canAccessApp: true,
      planName: 'Software Owner',
      capabilities: {
        maxShops: 99,
        maxEmployees: 999,
        repairModule: true,
        stockTransfer: true,
        advancedReports: true,
        whatsappShare: true,
        barcodeScan: true,
      },
    };
    const tenantId = user.role === 'SuperAdmin' ? null : user.tenant_id || 'tenant-1';

    if (tenantId) {
      const [[tenant]] = await pool.query('SELECT * FROM tenants WHERE id = ?', [tenantId]);
      let plan = null;
      if (tenant?.current_plan_id) {
        const [[p]] = await pool.query('SELECT * FROM subscription_plans WHERE id = ?', [tenant.current_plan_id]);
        plan = p || null;
      }
      subscription = computeSubscriptionState(tenant, plan);
    }

    const [permRows] = await pool.query(
      'SELECT permission_key, allowed FROM employee_permissions WHERE employee_id = ?',
      [user.id]
    );
    const permissions = permRows.filter((r) => Boolean(r.allowed)).map((r) => r.permission_key);

    req.tenantId = tenantId;
    req.subscription = subscription;
    req.user = {
      id: user.id,
      tenantId,
      name: user.name,
      mobile: user.mobile,
      phone: user.mobile,
      email: user.email,
      username: user.username,
      role: user.role,
      assignedShopId: user.assigned_shop_id,
      avatarUrl: user.avatar_url || '',
      permissions,
      subscription,
    };

    // Server-side shop scoping: Staff is always locked to their assigned shop
    const requestedShopId = req.headers['x-shop-id'] || req.query.shopId || 'all';
    req.shopScope = user.role === 'Admin' ? requestedShopId : user.assigned_shop_id || 'shop-1';

    next();
  } catch {
    return sendError(res, 'Invalid or expired session token.', 401);
  }
};

export const requireSuperAdmin = (req, res, next) => {
  if (req.user?.role !== 'SuperAdmin') {
    return sendError(res, 'Software Owner (SuperAdmin) access required.', 403);
  }
  next();
};

export const requireActiveSubscription = (req, res, next) => {
  // [SAAS FEATURE COMMENTED FOR SINGLE-OWNER MODE]
  return next();
  /*
  if (req.user?.role === 'SuperAdmin') return next();

  const sub = req.subscription;
  if (!sub || !sub.canBrowseApp) {
    return sendError(
      res,
      'Your business account is currently suspended. Please contact Software Owner.',
      402
    );
  }

  // Allow Browse-Only GET requests across all modules, but block write actions unless Trial / Active / Exempt
  if (req.method !== 'GET' && !sub.canPerformActions) {
    return res.status(402).json({
      success: false,
      code: sub.canStartTrial ? 'TRIAL_OR_PLAN_REQUIRED' : 'SUBSCRIPTION_REQUIRED',
      canStartTrial: Boolean(sub.canStartTrial),
      hasUsedTrial: Boolean(sub.hasUsedTrial),
      status: sub.status,
      subscription: sub,
      message: sub.canStartTrial
        ? 'You are in Browse-Only mode. Start your 3-Day Free Trial or Buy a Plan to perform this action.'
        : 'Your 3-day free trial or subscription has expired (1-time trial already used). Please buy a plan to continue.',
    });
  }

  next();
  */
};

export const requirePlanFeature = (_featureKey, _featureLabel = 'This feature') => (req, res, next) => {
  // [SAAS FEATURE COMMENTED FOR SINGLE-OWNER MODE]
  return next();
  /*
  if (req.user?.role === 'SuperAdmin') return next();
  if (req.subscription?.isExempt || req.subscription?.status === 'Trial') return next();
  const caps = req.subscription?.capabilities || {};
  if (caps[_featureKey] === false) {
    return res.status(403).json({
      success: false,
      code: 'PLAN_FEATURE_LOCKED',
      featureKey: _featureKey,
      message: `${_featureLabel} is not included in your current "${req.subscription?.planName || 'Starter'}" plan. Please upgrade to unlock it.`,
    });
  }
  next();
  */
};

export const requireAdmin = (req, res, next) => {
  if (req.user?.role !== 'Admin' && req.user?.role !== 'SuperAdmin') {
    return sendError(res, 'Admin access required for this operation.', 403);
  }
  next();
};

export const requirePermission = (...permissionKeys) => (req, res, next) => {
  if (req.user?.role === 'Admin' || req.user?.role === 'SuperAdmin') return next();
  const userPerms = Array.isArray(req.user?.permissions) ? req.user.permissions : [];
  if (permissionKeys.some((k) => userPerms.includes(k))) return next();
  return sendError(res, `Permission denied: requires "${permissionKeys.join(' or ')}".`, 403);
};
