import bcrypt from 'bcryptjs';
import { pool } from '../config/db.js';
import { env } from '../config/env.js';

const TENANT_TABLES = [
  'shops',
  'employees',
  'customers',
  'suppliers',
  'categories',
  'units',
  'items',
  'purchase_batches',
  'stock_transfers',
  'stock_adjustments',
  'sales_invoices',
  'purchase_bills',
  'payments',
  'cash_adjustments',
  'expenses',
  'repair_jobs',
  'sales_orders',
  'sales_returns',
  'delivery_challans',
  'purchase_orders',
  'audit_logs',
];

const SINGLE_COL_UNIQUES_TO_TENANT = [
  ['shops', 'code', 'uq_tenant_shop_code'],
  ['categories', 'name', 'uq_tenant_cat_name'],
  ['units', 'short_name', 'uq_tenant_unit_short'],
  ['items', 'sku', 'uq_tenant_item_sku'],
  ['items', 'barcode', 'uq_tenant_item_barcode'],
  ['purchase_batches', 'batch_code', 'uq_tenant_batch_code'],
  ['stock_transfers', 'transfer_number', 'uq_tenant_trf_num'],
  ['stock_adjustments', 'adjustment_number', 'uq_tenant_sadj_num'],
  ['sales_invoices', 'invoice_number', 'uq_tenant_inv_num'],
  ['sales_invoices', 'barcode_number', 'uq_tenant_inv_bc'],
  ['purchase_bills', 'bill_number', 'uq_tenant_pur_num'],
  ['payments', 'voucher_number', 'uq_tenant_pay_num'],
  ['cash_adjustments', 'adjustment_number', 'uq_tenant_cadj_num'],
  ['expenses', 'expense_number', 'uq_tenant_exp_num'],
  ['repair_jobs', 'ticket_number', 'uq_tenant_rep_num'],
  ['sales_orders', 'order_number', 'uq_tenant_so_num'],
  ['sales_returns', 'return_number', 'uq_tenant_sr_num'],
  ['delivery_challans', 'challan_number', 'uq_tenant_dc_num'],
  ['purchase_orders', 'order_number', 'uq_tenant_po_num'],
];

export const FULL_CAPABILITIES = {
  maxShops: 15,
  maxEmployees: 100,
  repairModule: true,
  stockTransfer: true,
  advancedReports: true,
  whatsappShare: true,
  barcodeScan: true,
};

export const PLAN_DEFAULT_CAPABILITIES = {
  'plan-monthly': {
    maxShops: 1,
    maxEmployees: 3,
    repairModule: false,
    stockTransfer: false,
    advancedReports: false,
    whatsappShare: true,
    barcodeScan: true,
  },
  'plan-quarterly': {
    maxShops: 3,
    maxEmployees: 12,
    repairModule: true,
    stockTransfer: true,
    advancedReports: true,
    whatsappShare: true,
    barcodeScan: true,
  },
  'plan-yearly': {
    maxShops: 15,
    maxEmployees: 100,
    repairModule: true,
    stockTransfer: true,
    advancedReports: true,
    whatsappShare: true,
    barcodeScan: true,
  },
};

export const parsePlanCapabilities = (plan) => {
  if (!plan || typeof plan === 'string') return { ...FULL_CAPABILITIES };
  const defaults = PLAN_DEFAULT_CAPABILITIES[plan.id] || {
    maxShops: Number(plan.max_shops) || 2,
    maxEmployees: Number(plan.max_employees) || 10,
    repairModule: true,
    stockTransfer: true,
    advancedReports: true,
    whatsappShare: true,
    barcodeScan: true,
  };
  let parsed = {};
  try {
    parsed = typeof plan.capabilities_json === 'string'
      ? JSON.parse(plan.capabilities_json || '{}')
      : (plan.capabilities_json || {});
  } catch {
    parsed = {};
  }
  return {
    ...defaults,
    ...(parsed || {}),
    maxShops: Number(plan.max_shops) || defaults.maxShops || 2,
    maxEmployees: Number(plan.max_employees) || defaults.maxEmployees || 10,
  };
};

export const computeSubscriptionState = (tenant, planOrName = '') => {
  const planObj = planOrName && typeof planOrName === 'object' ? planOrName : null;
  const planName = planObj ? planObj.name || '' : String(planOrName || '');

  if (!tenant) {
    return {
      status: 'Trial',
      isExempt: false,
      hasUsedTrial: false,
      canStartTrial: false,
      canBrowseApp: true,
      canPerformActions: true,
      canAccessApp: true,
      daysLeft: 3,
      planId: null,
      planName: '3-Day Free Trial',
      trialStartsAt: null,
      trialEndsAt: null,
      subscriptionStartsAt: null,
      subscriptionEndsAt: null,
      capabilities: { ...FULL_CAPABILITIES },
    };
  }

  const hasUsedTrial = Boolean(tenant.has_used_trial || tenant.trial_starts_at);

  if (Boolean(tenant.is_exempt) || tenant.subscription_status === 'Exempt') {
    return {
      status: 'Exempt',
      isExempt: true,
      hasUsedTrial: false,
      canStartTrial: false,
      canBrowseApp: true,
      canPerformActions: true,
      canAccessApp: true,
      daysLeft: null,
      planId: tenant.current_plan_id || null,
      planName: 'Founding Client — Lifetime Free',
      trialStartsAt: null,
      trialEndsAt: null,
      subscriptionStartsAt: null,
      subscriptionEndsAt: null,
      capabilities: { ...FULL_CAPABILITIES },
    };
  }

  if (tenant.subscription_status === 'Suspended') {
    return {
      status: 'Suspended',
      isExempt: false,
      hasUsedTrial,
      canStartTrial: false,
      canBrowseApp: false,
      canPerformActions: false,
      canAccessApp: false,
      daysLeft: 0,
      planId: tenant.current_plan_id || null,
      planName: planName || 'Suspended',
      trialStartsAt: tenant.trial_starts_at,
      trialEndsAt: tenant.trial_ends_at,
      subscriptionStartsAt: tenant.subscription_starts_at,
      subscriptionEndsAt: tenant.subscription_ends_at,
      capabilities: { maxShops: 1, maxEmployees: 1, repairModule: false, stockTransfer: false, advancedReports: false, whatsappShare: false, barcodeScan: false },
    };
  }

  const now = Date.now();
  const subEnd = tenant.subscription_ends_at ? new Date(tenant.subscription_ends_at).getTime() : 0;
  if (subEnd > now && (tenant.subscription_status === 'Active' || subEnd > 0)) {
    const daysLeft = Math.max(1, Math.ceil((subEnd - now) / (1000 * 60 * 60 * 24)));
    return {
      status: 'Active',
      isExempt: false,
      hasUsedTrial,
      canStartTrial: false,
      canBrowseApp: true,
      canPerformActions: true,
      canAccessApp: true,
      daysLeft,
      planId: tenant.current_plan_id || null,
      planName: planName || 'Active Paid Plan',
      trialStartsAt: tenant.trial_starts_at,
      trialEndsAt: tenant.trial_ends_at,
      subscriptionStartsAt: tenant.subscription_starts_at,
      subscriptionEndsAt: tenant.subscription_ends_at,
      capabilities: parsePlanCapabilities(planObj),
    };
  }

  const trialEnd = tenant.trial_ends_at ? new Date(tenant.trial_ends_at).getTime() : 0;
  if (trialEnd > now) {
    const daysLeft = Math.max(1, Math.ceil((trialEnd - now) / (1000 * 60 * 60 * 24)));
    return {
      status: 'Trial',
      isExempt: false,
      hasUsedTrial: true,
      canStartTrial: false,
      canBrowseApp: true,
      canPerformActions: true,
      canAccessApp: true,
      daysLeft,
      planId: tenant.current_plan_id || null,
      planName: '3-Day Free Trial (Full Access)',
      trialStartsAt: tenant.trial_starts_at,
      trialEndsAt: tenant.trial_ends_at,
      subscriptionStartsAt: tenant.subscription_starts_at,
      subscriptionEndsAt: tenant.subscription_ends_at,
      capabilities: { ...FULL_CAPABILITIES },
    };
  }

  if (tenant.subscription_status === 'PendingTrial' && !hasUsedTrial) {
    return {
      status: 'PendingTrial',
      isExempt: false,
      hasUsedTrial: false,
      canStartTrial: true,
      canBrowseApp: true,
      canPerformActions: false,
      canAccessApp: true,
      daysLeft: 0,
      planId: null,
      planName: 'Browse-Only (Activate Trial or Buy Plan)',
      trialStartsAt: null,
      trialEndsAt: null,
      subscriptionStartsAt: null,
      subscriptionEndsAt: null,
      capabilities: { ...FULL_CAPABILITIES },
    };
  }

  return {
    status: 'Expired',
    isExempt: false,
    hasUsedTrial,
    canStartTrial: !hasUsedTrial,
    canBrowseApp: true,
    canPerformActions: false,
    canAccessApp: true,
    daysLeft: 0,
    planId: tenant.current_plan_id || null,
    planName: planName || 'Trial / Plan Expired',
    trialStartsAt: tenant.trial_starts_at,
    trialEndsAt: tenant.trial_ends_at,
    subscriptionStartsAt: tenant.subscription_starts_at,
    subscriptionEndsAt: tenant.subscription_ends_at,
    capabilities: { ...FULL_CAPABILITIES },
  };
};

let saasReadyPromise = null;

export async function ensureSaasReady(force = false) {
  if (!force && saasReadyPromise) return saasReadyPromise;
  saasReadyPromise = (async () => {
    const dbName = env.db.database;

    // 1. Create SaaS Tables
    await pool.query(`
      CREATE TABLE IF NOT EXISTS tenants (
        id VARCHAR(40) PRIMARY KEY,
        business_name VARCHAR(150) NOT NULL,
        owner_name VARCHAR(120) NOT NULL,
        mobile VARCHAR(20) DEFAULT '',
        email VARCHAR(120) DEFAULT '',
        city VARCHAR(80) DEFAULT '',
        is_exempt BOOLEAN NOT NULL DEFAULT FALSE,
        has_used_trial BOOLEAN NOT NULL DEFAULT FALSE,
        subscription_status ENUM('Exempt', 'PendingTrial', 'Trial', 'Active', 'Expired', 'Suspended') NOT NULL DEFAULT 'PendingTrial',
        current_plan_id VARCHAR(40) NULL,
        trial_starts_at DATETIME NULL,
        trial_ends_at DATETIME NULL,
        subscription_starts_at DATETIME NULL,
        subscription_ends_at DATETIME NULL,
        notes TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB
    `);

    // Ensure new SaaS columns exist on upgraded DBs
    const [tenantCols] = await pool.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'tenants'`,
      [dbName]
    );
    const tenantColNames = new Set(tenantCols.map((c) => c.COLUMN_NAME));
    if (!tenantColNames.has('has_used_trial')) {
      await pool.query(`ALTER TABLE tenants ADD COLUMN has_used_trial BOOLEAN NOT NULL DEFAULT FALSE AFTER is_exempt`).catch(() => {});
    }
    await pool.query(
      `ALTER TABLE tenants MODIFY COLUMN subscription_status ENUM('Exempt', 'PendingTrial', 'Trial', 'Active', 'Expired', 'Suspended') NOT NULL DEFAULT 'PendingTrial'`
    ).catch(() => {});
    await pool.query(
      `UPDATE tenants SET has_used_trial = TRUE WHERE is_exempt = FALSE AND (trial_starts_at IS NOT NULL OR subscription_status IN ('Trial', 'Active', 'Expired'))`
    ).catch(() => {});

    await pool.query(`
      CREATE TABLE IF NOT EXISTS subscription_plans (
        id VARCHAR(40) PRIMARY KEY,
        name VARCHAR(120) NOT NULL,
        duration_days INT NOT NULL DEFAULT 30,
        price DECIMAL(12,2) NOT NULL DEFAULT 0.00,
        max_shops INT NOT NULL DEFAULT 2,
        max_employees INT NOT NULL DEFAULT 10,
        description TEXT,
        features_json JSON,
        capabilities_json JSON,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB
    `);

    const [planCols] = await pool.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'subscription_plans'`,
      [dbName]
    );
    if (!planCols.some((c) => c.COLUMN_NAME === 'capabilities_json')) {
      await pool.query(`ALTER TABLE subscription_plans ADD COLUMN capabilities_json JSON NULL AFTER features_json`).catch(() => {});
    }

    await pool.query(`
      CREATE TABLE IF NOT EXISTS subscription_purchases (
        id VARCHAR(40) PRIMARY KEY,
        tenant_id VARCHAR(40) NOT NULL,
        plan_id VARCHAR(40) NULL,
        plan_name VARCHAR(120) NOT NULL,
        buyer_name VARCHAR(120) NOT NULL,
        buyer_mobile VARCHAR(20) DEFAULT '',
        buyer_email VARCHAR(120) DEFAULT '',
        amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
        payment_method VARCHAR(50) NOT NULL DEFAULT 'UPI',
        transaction_ref VARCHAR(120) DEFAULT '',
        payment_status ENUM('Paid', 'Pending', 'Failed') NOT NULL DEFAULT 'Paid',
        duration_days INT NOT NULL DEFAULT 30,
        starts_at DATETIME NOT NULL,
        ends_at DATETIME NOT NULL,
        notes TEXT,
        recorded_by VARCHAR(120) DEFAULT 'Self Checkout',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_sub_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);

    // 2. Extend employees.role ENUM to allow SuperAdmin
    await pool.query(
      `ALTER TABLE employees MODIFY COLUMN role ENUM('SuperAdmin', 'Admin', 'Staff') NOT NULL DEFAULT 'Staff'`
    ).catch(() => {});

    // 3. Ensure tenant_id exists on all business tables (backfill existing rows to founding client 'tenant-1')
    for (const tbl of TENANT_TABLES) {
      const [cols] = await pool.query(
        `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = 'tenant_id'`,
        [dbName, tbl]
      );
      if (cols.length === 0) {
        const defaultExpr = tbl === 'employees' ? "VARCHAR(40) NULL DEFAULT 'tenant-1'" : "VARCHAR(40) NOT NULL DEFAULT 'tenant-1'";
        await pool.query(`ALTER TABLE \`${tbl}\` ADD COLUMN tenant_id ${defaultExpr}`).catch(() => {});
        await pool.query(`CREATE INDEX idx_${tbl}_tenant ON \`${tbl}\` (tenant_id)`).catch(() => {});
      }
    }

    // 4. Convert single-column unique constraints into (tenant_id, col) so multi-tenant owners don't collide
    for (const [tbl, col, idxName] of SINGLE_COL_UNIQUES_TO_TENANT) {
      const [stats] = await pool.query(
        `SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND NON_UNIQUE = 0 AND INDEX_NAME != 'PRIMARY'
         GROUP BY INDEX_NAME
         HAVING COUNT(*) = 1 AND MAX(COLUMN_NAME) = ?`,
        [dbName, tbl, col]
      );
      for (const s of stats) {
        await pool.query(`ALTER TABLE \`${tbl}\` DROP INDEX \`${s.INDEX_NAME}\``).catch(() => {});
      }
      await pool.query(`ALTER TABLE \`${tbl}\` ADD UNIQUE KEY \`${idxName}\` (tenant_id, \`${col}\`)`).catch(() => {});
    }

    await seedSaasBaseline();
  })();

  try {
    await saasReadyPromise;
  } catch (err) {
    saasReadyPromise = null;
    throw err;
  }
}

export async function seedSaasBaseline() {
  // Default Subscription Plans with tier-based capabilities
  await pool.query(
    `INSERT IGNORE INTO subscription_plans (id, name, duration_days, price, max_shops, max_employees, description, features_json, capabilities_json, is_active) VALUES
    ('plan-monthly', 'Monthly Starter', 30, 499.00, 1, 3, 'Single branch retail & wholesale billing with global barcodes', ?, ?, TRUE),
    ('plan-quarterly', 'Growth Business', 90, 1299.00, 3, 12, 'Save 13% • Multi-branch Stock Transfer, Repair Desk & P&L', ?, ?, TRUE),
    ('plan-yearly', 'Yearly Business Pro', 365, 4499.00, 15, 100, 'Save 25% • Unlimited workflows, 15 branches & 100 staff', ?, ?, TRUE)`,
    [
      JSON.stringify(['1 Shop / Branch', 'Up to 3 Staff Accounts', 'Retail & Wholesale Billing', 'Global Barcode & Basic Reports', 'WhatsApp Invoice Share']),
      JSON.stringify(PLAN_DEFAULT_CAPABILITIES['plan-monthly']),
      JSON.stringify(['Up to 3 Shops / Branches', 'Up to 12 Staff Permission Accounts', 'Inter-Shop Stock Transfer', 'Repairing Desk & Job Billing', 'Profit & Loss + Cash Flow Reports']),
      JSON.stringify(PLAN_DEFAULT_CAPABILITIES['plan-quarterly']),
      JSON.stringify(['Up to 15 Shops / Branches', 'Up to 100 Staff Accounts', 'All 10 Real-Time Reports & CSV', 'Repair Desk + Stock Transfer', 'Priority Support']),
      JSON.stringify(PLAN_DEFAULT_CAPABILITIES['plan-yearly']),
    ]
  );

  // Backfill capabilities_json on pre-existing seeded plans where NULL
  for (const [planId, caps] of Object.entries(PLAN_DEFAULT_CAPABILITIES)) {
    await pool.query(
      `UPDATE subscription_plans SET capabilities_json = ? WHERE id = ? AND capabilities_json IS NULL`,
      [JSON.stringify(caps), planId]
    ).catch(() => {});
  }

  // Founding Client (Exempt — Lifetime Free, never needs subscription!)
  await pool.query(
    `INSERT IGNORE INTO tenants (id, business_name, owner_name, mobile, email, city, is_exempt, subscription_status, notes) VALUES
    ('tenant-1', 'Lamington & Andheri Mobile Hub (Founding Client)', 'Ankit Sharma', '9820011223', 'ankit@vyaparix.com', 'Mumbai', TRUE, 'Exempt', 'Original client account — Lifetime Free (No subscription required)')`
  );
  // Ensure ONLY tenant-1 (Founding Client) stays marked Exempt
  await pool.query(
    `UPDATE tenants SET is_exempt = TRUE, subscription_status = 'Exempt' WHERE id = 'tenant-1'`
  );
  await pool.query(
    `UPDATE tenants SET is_exempt = FALSE, subscription_status = CASE WHEN subscription_ends_at > NOW() THEN 'Active' WHEN trial_ends_at > NOW() THEN 'Trial' ELSE 'PendingTrial' END WHERE id <> 'tenant-1' AND is_exempt = TRUE`
  ).catch(() => {});

  // Super Admin Account (Software Owner)
  const superHash = await bcrypt.hash('super123', 10);
  await pool.query(
    `INSERT IGNORE INTO employees (id, tenant_id, name, mobile, email, username, password_hash, role, assigned_shop_id, status, notes)
     VALUES ('emp-superadmin', NULL, 'Software Owner (Super Admin)', '9900000001', 'owner@vyaparix.com', 'superadmin', ?, 'SuperAdmin', NULL, 'Active', 'SaaS Platform Owner Dashboard Account')`,
    [superHash]
  );

  // Clean up previously seeded demo tenants so ONLY SuperAdmin + Founding Client exist by default
  await pool.query(
    `DELETE FROM employees WHERE id IN ('emp-t2-admin', 'emp-t3-admin', 'emp-t4-admin', 'emp-t5-admin')`
  ).catch(() => {});
  await pool.query(
    `DELETE FROM shops WHERE id IN ('shop-t2-1', 'shop-t3-1', 'shop-t4-1', 'shop-t5-1')`
  ).catch(() => {});
  await pool.query(
    `DELETE FROM tenants WHERE id IN ('tenant-2', 'tenant-3', 'tenant-4', 'tenant-5')`
  ).catch(() => {});
}
