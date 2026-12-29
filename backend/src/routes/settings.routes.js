import express from 'express';
import { pool } from '../config/db.js';
import { authenticate, requireAdmin, requireActiveSubscription } from '../middlewares/auth.middleware.js';
import { sendSuccess } from '../utils/response.js';

const router = express.Router();

// Public GET so Login screen & browser title render dynamic Logo & Software Name before login
router.get('/', async (_req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT * FROM app_settings WHERE id = 1');
    const row = rows[0] || {};
    return sendSuccess(res, {
      appName: row.app_name || 'Vyaparix',
      appBadge: row.app_badge || 'OS',
      appSubtitle: row.app_subtitle || 'Business & Inventory ERP',
      logoUrl: row.logo_url || '',
      businessName: row.business_name || 'Vyaparix Telecom Wholesale',
      tradeName: row.trade_name || 'Vyaparix Mobile ERP',
      tagline: row.tagline || '',
      phone: row.phone || '',
      email: row.email || '',
      website: row.website || '',
      address: row.address || '',
      invoicePrefix: row.invoice_prefix || 'INV-2026-',
      purchasePrefix: row.purchase_prefix || 'PUR-2026-',
      transferPrefix: row.transfer_prefix || 'TRF-2026-',
      enableSplitPayments: Boolean(row.enable_split_payments),
      enableWhatsappAlerts: Boolean(row.enable_whatsapp_alerts),
    });
  } catch (err) {
    next(err);
  }
});

router.put('/', authenticate, requireActiveSubscription, requireAdmin, async (req, res, next) => {
  try {
    const b = req.body;
    await pool.query(
      `UPDATE app_settings SET
        app_name = COALESCE(?, app_name),
        app_badge = COALESCE(?, app_badge),
        app_subtitle = COALESCE(?, app_subtitle),
        logo_url = COALESCE(?, logo_url),
        business_name = COALESCE(?, business_name),
        trade_name = COALESCE(?, trade_name),
        tagline = COALESCE(?, tagline),
        phone = COALESCE(?, phone),
        email = COALESCE(?, email),
        website = COALESCE(?, website),
        address = COALESCE(?, address),
        invoice_prefix = COALESCE(?, invoice_prefix)
      WHERE id = 1`,
      [
        b.appName ?? null,
        b.appBadge ?? null,
        b.appSubtitle ?? null,
        b.logoUrl !== undefined ? b.logoUrl : null,
        b.businessName ?? null,
        b.tradeName ?? null,
        b.tagline ?? null,
        b.phone ?? null,
        b.email ?? null,
        b.website ?? null,
        b.address ?? null,
        b.invoicePrefix ?? null,
      ]
    );
    const [updated] = await pool.query('SELECT * FROM app_settings WHERE id = 1');
    return sendSuccess(res, updated[0], 'Branding & business settings updated');
  } catch (err) {
    next(err);
  }
});

export default router;
