import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { ensureSaasReady } from '../services/saasInit.js';
import { ensureRepairSeparationReady } from '../services/repairSchema.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALL_PERM_KEYS = [
  'view_dashboard',
  'view_customers',
  'create_customers',
  'add_customer',
  'edit_customers',
  'edit_customer',
  'delete_customers',
  'delete_customer',
  'view_customer_history',
  'send_reminders',
  'view_inventory',
  'create_inventory',
  'add_item',
  'edit_inventory',
  'edit_item',
  'delete_inventory',
  'delete_item',
  'view_purchase_history',
  'stock_adjustment',
  'stock_transfer',
  'view_sales',
  'create_sales',
  'create_invoice',
  'edit_sales',
  'edit_invoice',
  'delete_sales',
  'cancel_invoice',
  'view_purchases',
  'create_purchases',
  'create_purchase',
  'edit_purchases',
  'edit_purchase',
  'delete_purchases',
  'cancel_purchase',
  'view_supplier_history',
  'view_payments',
  'create_payments',
  'receive_payment',
  'make_payment',
  'view_cash',
  'view_cash_bank',
  'cash_adjustment',
  'view_repairs',
  'create_repairs',
  'edit_repairs',
  'manage_repair_customers',
  'bill_repairs',
  'view_reports',
  'view_sales_report',
  'view_purchase_report',
  'view_stock_report',
  'view_outstanding_report',
  'view_profit_loss',
  'view_activity_report',
  'view_employees',
  'add_employee',
  'edit_employee',
  'manage_permissions',
  'view_shops',
  'manage_shops',
];

// Staff default: excludes stock_adjustment, cash_adjustment, view_profit_loss, manage_permissions, manage_shops
const STAFF_PERM_KEYS = [
  'view_dashboard',
  'view_customers',
  'create_customers',
  'add_customer',
  'edit_customers',
  'edit_customer',
  'send_reminders',
  'view_inventory',
  'create_inventory',
  'add_item',
  'edit_inventory',
  'edit_item',
  'view_purchase_history',
  'stock_transfer',
  'view_sales',
  'create_sales',
  'create_invoice',
  'view_purchases',
  'create_purchases',
  'create_purchase',
  'view_payments',
  'create_payments',
  'receive_payment',
  'make_payment',
  'view_cash',
  'view_cash_bank',
  'view_repairs',
  'create_repairs',
  'edit_repairs',
  'manage_repair_customers',
  'bill_repairs',
  'view_reports',
  'view_sales_report',
  'view_purchase_report',
  'view_stock_report',
  'view_outstanding_report',
  'view_shops',
];

const daysAgo = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export async function runSeed({ resetAll = true } = {}) {
  const schemaPath = path.resolve(__dirname, '../../sql/schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');

  const conn = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    allowPublicKeyRetrieval: true,
    multipleStatements: true,
  });

  try {
    await conn.query(schemaSql);
    await conn.query(`USE \`${env.db.database}\``);

    if (resetAll) {
      await conn.query('SET FOREIGN_KEY_CHECKS = 0');
      const tables = [
        'audit_logs', 'repair_jobs', 'expenses', 'cash_adjustments', 'payments',
        'purchase_orders', 'purchase_bill_items', 'purchase_bills',
        'delivery_challans', 'sales_returns', 'sales_orders',
        'sales_invoice_items', 'sales_invoices',
        'stock_adjustments', 'stock_transfer_items', 'stock_transfers',
        'purchase_batches', 'shop_inventory', 'items', 'units', 'categories',
        'suppliers', 'customers', 'employee_permissions', 'employees', 'app_settings', 'shops',
      ];
      for (const tbl of tables) {
        await conn.query(`TRUNCATE TABLE ${tbl}`);
      }
      await conn.query('SET FOREIGN_KEY_CHECKS = 1');
    }

    // 1. Two Distinct Branches / Shops
    await conn.query(
      `INSERT IGNORE INTO shops (id, code, name, city, address, phone, email, is_primary, opening_cash, opening_bank, opening_upi, status) VALUES
      ('shop-1', 'SHOP-A', 'Lamington Wholesale Hub (Shop A)', 'Mumbai', 'Shop 14, Tara Temple Lane, Lamington Road, Mumbai 400007', '9820011223', 'wholesale@vyaparix.com', TRUE, 45000.00, 185000.00, 28000.00, 'Active'),
      ('shop-2', 'SHOP-B', 'Andheri Retail & Repair (Shop B)', 'Mumbai', 'G-8, Crystal Plaza, Andheri West, Mumbai 400053', '9820011224', 'andheri@vyaparix.com', FALSE, 22000.00, 92000.00, 16500.00, 'Active')`
    );

    // 2. Branding Settings
    await conn.query(
      `INSERT IGNORE INTO app_settings (id, app_name, app_badge, app_subtitle, logo_url, business_name, trade_name, tagline, phone, email, website, address) VALUES
      (1, 'Vyaparix', 'ERP', 'Mobile Parts, Wholesale & Repairing', '', 'Shree Ganesh Telecom & Spares', 'Vyaparix Mobile ERP', 'Wholesale Spares, Retail Accessories & Repair Desk', '9820011223', 'care@ganeshtelecom.in', 'www.ganeshtelecom.in', 'Lamington Road & Andheri West, Mumbai')`
    );

    // 3. Employees (Admin + 2 Staff)
    const adminHash = await bcrypt.hash('Admin@2026', 10);
    const staffHash = await bcrypt.hash('Staff@123', 10);
    await conn.query(
      `INSERT IGNORE INTO employees (id, name, mobile, email, username, password_hash, role, assigned_shop_id, status, notes) VALUES
      ('emp-admin', 'Ankit Sharma', '9820011223', 'admin@vyaparix.com', 'admin', ?, 'Admin', 'shop-1', 'Active', 'Owner & Primary Administrator'),
      ('emp-101', 'Rahul Verma', '9820044551', 'rahul@vyaparix.com', 'EMP-101', ?, 'Staff', 'shop-1', 'Active', 'Lamington Wholesale Billing Desk'),
      ('emp-102', 'Neha Patel', '9820044552', 'neha@vyaparix.com', 'EMP-102', ?, 'Staff', 'shop-2', 'Active', 'Andheri Retail & Repair Counter')`,
      [adminHash, staffHash, staffHash]
    );

    for (const perm of ALL_PERM_KEYS) {
      await conn.query('INSERT IGNORE INTO employee_permissions (employee_id, permission_key, allowed) VALUES (?, ?, ?)', ['emp-admin', perm, true]);
      const staffAllowed = STAFF_PERM_KEYS.includes(perm);
      await conn.query('INSERT IGNORE INTO employee_permissions (employee_id, permission_key, allowed) VALUES (?, ?, ?)', ['emp-101', perm, staffAllowed]);
      await conn.query('INSERT IGNORE INTO employee_permissions (employee_id, permission_key, allowed) VALUES (?, ?, ?)', ['emp-102', perm, staffAllowed]);
    }

    // 4. Categories & Units
    await conn.query(
      `INSERT IGNORE INTO categories (id, name, description) VALUES
      ('cat-1', 'Displays & Folders', 'OLED, AMOLED, Incell & OG LCD display combos'),
      ('cat-2', 'Batteries & Charging', 'Mobile batteries, Type-C sub-boards & charging flex'),
      ('cat-3', 'Spare Parts & ICs', 'Ringer, mic, camera glass, back glass & power ICs'),
      ('cat-4', 'Chargers, Cables & Audio', 'PD adapters, braided cables, TWS & neckbands'),
      ('cat-5', 'Tempered Glass & Covers', '11D tempered glass, UV glass & MagSafe cases')`
    );

    await conn.query(
      `INSERT IGNORE INTO units (id, name, short_name, precision_digits) VALUES
      ('unit-1', 'Pieces', 'Pcs', 0),
      ('unit-2', 'Box Pack', 'Box', 0),
      ('unit-3', 'Set / Kit', 'Set', 0)`
    );

    // 5. Customers (6 Wholesale/Retailer B2B + 5 Retail/Repairing Consumers)
    await conn.query(
      `INSERT IGNORE INTO customers (id, name, phone, email, address, customer_type, opening_balance, credit_limit, notes) VALUES
      ('cust-1', 'Shree Ram Mobile Gallery', '9819011001', 'shreeram@gmail.com', 'Dadar East, Mumbai', 'Wholesaler', 12000.00, 150000.00, 'Weekly wholesale folder buyer'),
      ('cust-2', 'Metro Telecom World', '9821022002', 'metrotelecom@yahoo.com', 'Thane Station Road', 'Wholesaler', 8500.00, 120000.00, 'Buys displays & batteries in bulk'),
      ('cust-3', 'A1 Mobile Care & Parts', '9833033003', 'a1care@gmail.com', 'Vashi Sector 17, Navi Mumbai', 'Retailer', 0.00, 80000.00, 'Counter spare parts dealer'),
      ('cust-4', 'Patel Communication', '9867044004', 'patelcomm@gmail.com', 'Borivali West, Mumbai', 'Wholesaler', 15000.00, 200000.00, '15 days credit cycle'),
      ('cust-5', 'Kalyani Electronics', '9769055005', 'kalyani@gmail.com', 'Kalyan West, Thane', 'Retailer', 3500.00, 60000.00, 'Accessories & tempered glass dealer'),
      ('cust-6', 'Sagar Gadgets Hub', '9892066006', 'sagargadgets@gmail.com', 'Ghatkopar East, Mumbai', 'Wholesaler', 0.00, 100000.00, 'Fast UPI payer'),
      ('cust-7', 'Rohan Deshmukh', '9870112233', '', 'Andheri West, Mumbai', 'Consumer', 0.00, 25000.00, 'Retail display replacement customer'),
      ('cust-8', 'Priya Nair', '9820778899', '', 'Versova, Andheri West', 'Consumer', 0.00, 25000.00, 'iPhone battery service'),
      ('cust-9', 'Sameer Kulkarni', '9765443322', '', 'Jogeshwari East, Mumbai', 'Consumer', 0.00, 25000.00, 'Walk-in charger + repair'),
      ('cust-10', 'Ayesha Khan', '9920556677', '', 'Bandra West, Mumbai', 'Consumer', 0.00, 25000.00, 'OnePlus back glass job'),
      ('cust-11', 'Vikram Joshi', '9811887766', '', 'Malad West, Mumbai', 'Consumer', 0.00, 25000.00, 'Walk-in retail buyer')`
    );

    // 6. Suppliers (5 Indian Spares Importers/Distributors)
    await conn.query(
      `INSERT IGNORE INTO suppliers (id, name, phone, email, address, payment_terms, opening_balance, notes) VALUES
      ('supp-1', 'Kesar Mobile Spares Pvt Ltd', '9820990011', 'orders@kesarspares.in', 'Manish Market, CST, Mumbai', '15 Days Net', 24000.00, 'Primary OLED & OG folder importer'),
      ('supp-2', 'Mahavir Telecom Imports', '9821880022', 'billing@mahavirtelecom.in', 'Gaffar Market, Karol Bagh, Delhi', '30 Days Net', 18000.00, 'Batteries & sub-board specialist'),
      ('supp-3', 'Bajaj Accessories Distributor', '9833770033', 'sales@bajajacc.com', 'Lamington Road, Mumbai', 'Immediate / UPI', 0.00, 'Chargers, cables & audio'),
      ('supp-4', 'Global IC & Flex House', '9867660044', 'globalflex@gmail.com', 'grant Road East, Mumbai', '7 Days Net', 6500.00, 'ICs, flex cables & BGA tools'),
      ('supp-5', 'SuperShield Glass Mfg', '9892550055', 'dispatch@supershield.in', 'Bhiwandi Warehouse, Thane', '15 Days Net', 4000.00, '11D & UV Tempered Glass supplier')`
    );

    // 7. 12 Products with SAME Global Barcode across Shop A & Shop B, plus Wholesale & Retail pricing & Min Wholesale Qty
    await conn.query(
      `INSERT IGNORE INTO items (id, name, sku, barcode, category_id, brand, unit, mrp, wholesale_price, retail_price, purchase_price, min_wholesale_qty, min_stock, description) VALUES
      ('item-1', 'Samsung Galaxy A15 OLED Folder OG', 'DSP-SAM-A15', '8901001000011', 'cat-1', 'Samsung', 'Pcs', 3499.00, 1950.00, 2750.00, 1650.00, 3, 5, 'Original quality Super AMOLED display combo'),
      ('item-2', 'iPhone 13 Soft OLED Display Assembly', 'DSP-APL-13', '8901001000028', 'cat-1', 'Apple', 'Pcs', 6499.00, 3850.00, 5200.00, 3400.00, 2, 4, 'TrueTone programmable Soft OLED assembly'),
      ('item-3', 'Redmi Note 12 5G Incell Folder', 'DSP-XIA-RN12', '8901001000035', 'cat-1', 'Xiaomi', 'Pcs', 2299.00, 1180.00, 1850.00, 960.00, 5, 6, 'High brightness replacement folder'),
      ('item-4', 'OnePlus Nord CE 3 Display Combo', 'DSP-ONP-CE3', '8901001000042', 'cat-1', 'OnePlus', 'Pcs', 4499.00, 2450.00, 3400.00, 2100.00, 3, 5, 'Fingerprint supported AMOLED folder'),
      ('item-5', 'iPhone 11 Zero-Cycle High Cap Battery', 'BAT-APL-11', '8901001000059', 'cat-2', 'Apple', 'Pcs', 1899.00, 820.00, 1450.00, 640.00, 5, 8, '3110mAh zero-cycle battery with adhesive'),
      ('item-6', 'Samsung M31 / F41 6000mAh Battery OG', 'BAT-SAM-M31', '8901001000066', 'cat-2', 'Samsung', 'Pcs', 1499.00, 590.00, 1050.00, 440.00, 5, 8, 'Original capacity EB-BM207ABY battery'),
      ('item-7', 'Redmi Note 10 Pro Type-C Sub Board', 'CHG-XIA-N10P', '8901001000073', 'cat-2', 'Xiaomi', 'Pcs', 599.00, 195.00, 450.00, 135.00, 10, 12, 'Fast charging IC + mic sub board'),
      ('item-8', 'iPhone 14 Pro Max Camera Lens Glass Ring', 'SPR-APL-14CAM', '8901001000080', 'cat-3', 'Apple', 'Set', 499.00, 140.00, 350.00, 90.00, 10, 10, 'Sapphire coated triple lens set'),
      ('item-9', 'Samsung S23 Back Glass Housing OG', 'SPR-SAM-S23BG', '8901001000097', 'cat-3', 'Samsung', 'Pcs', 1299.00, 480.00, 950.00, 340.00, 4, 5, 'Pre-installed camera frame & adhesive'),
      ('item-10', '20W USB-C PD Fast Adapter (Box)', 'ACC-PD-20W', '8901001000103', 'cat-4', 'Universal', 'Box', 999.00, 320.00, 599.00, 240.00, 10, 15, 'BIS certified 20W PD fast wall charger'),
      ('item-11', '65W Type-C Braided Data Cable 1.2M', 'ACC-CBL-65W', '8901001000110', 'cat-4', 'Universal', 'Pcs', 399.00, 110.00, 249.00, 75.00, 20, 20, 'VOOC/Warp fast charging nylon cable'),
      ('item-12', '11D Edge-to-Edge Tempered Glass Pack', 'GLS-11D-MIX', '8901001000127', 'cat-5', 'SuperShield', 'Box', 299.00, 48.00, 150.00, 28.00, 25, 15, 'Multi-model 9H anti-oil edge tempered glass')`
    );

    // 8. Shop-wise Inventory (Distinct Stock Levels per Shop + Intentional Low Stock Alerts)
    await conn.query(
      `INSERT IGNORE INTO shop_inventory (shop_id, item_id, quantity) VALUES
      ('shop-1', 'item-1', 28), ('shop-2', 'item-1', 7),
      ('shop-1', 'item-2', 14), ('shop-2', 'item-2', 3),
      ('shop-1', 'item-3', 32), ('shop-2', 'item-3', 11),
      ('shop-1', 'item-4', 4),  ('shop-2', 'item-4', 6),
      ('shop-1', 'item-5', 22), ('shop-2', 'item-5', 9),
      ('shop-1', 'item-6', 25), ('shop-2', 'item-6', 5),
      ('shop-1', 'item-7', 45), ('shop-2', 'item-7', 14),
      ('shop-1', 'item-8', 30), ('shop-2', 'item-8', 12),
      ('shop-1', 'item-9', 16), ('shop-2', 'item-9', 3),
      ('shop-1', 'item-10', 55), ('shop-2', 'item-10', 18),
      ('shop-1', 'item-11', 70), ('shop-2', 'item-11', 24),
      ('shop-1', 'item-12', 110), ('shop-2', 'item-12', 40)`
    );

    // 9. Historical Purchase Bills across Today, This Week, and Earlier This Month + Split Payments + Batches
    const d0 = daysAgo(0);
    const d2 = daysAgo(2);
    const d4 = daysAgo(4);
    const d8 = daysAgo(8);

    await conn.query(
      `INSERT IGNORE INTO purchase_bills (id, bill_number, bill_date, shop_id, supplier_id, supplier_name, grand_total, cash_paid, upi_paid, bank_paid, card_paid, cheque_paid, paid_amount, pending_amount, payment_method, payment_status, status, notes, created_by) VALUES
      ('pur-1', 'PUR-2026-0101', ?, 'shop-1', 'supp-1', 'Kesar Mobile Spares Pvt Ltd', 72500.00, 22500.00, 0.00, 35000.00, 0.00, 0.00, 57500.00, 15000.00, 'Split', 'Partial', 'Active', 'Samsung & Apple display lot', 'emp-admin'),
      ('pur-2', 'PUR-2026-0102', ?, 'shop-2', 'supp-2', 'Mahavir Telecom Imports', 21400.00, 10000.00, 11400.00, 0.00, 0.00, 0.00, 21400.00, 0.00, 'Split', 'Paid', 'Active', 'Andheri branch batteries & sub boards', 'emp-admin'),
      ('pur-3', 'PUR-2026-0103', ?, 'shop-1', 'supp-3', 'Bajaj Accessories Distributor', 19450.00, 0.00, 19450.00, 0.00, 0.00, 0.00, 19450.00, 0.00, 'UPI', 'Paid', 'Active', '20W PD chargers & cables carton', 'emp-admin'),
      ('pur-4', 'PUR-2026-0104', ?, 'shop-1', 'supp-1', 'Kesar Mobile Spares Pvt Ltd', 34000.00, 14000.00, 10000.00, 0.00, 0.00, 0.00, 24000.00, 10000.00, 'Split', 'Partial', 'Active', 'Fresh OLED stock replenishment', 'emp-admin'),
      ('pur-5', 'PUR-2026-0105', ?, 'shop-2', 'supp-5', 'SuperShield Glass Mfg', 5600.00, 5600.00, 0.00, 0.00, 0.00, 0.00, 5600.00, 0.00, 'Cash', 'Paid', 'Active', 'Tempered glass bulk boxes', 'emp-102')`,
      [d8, d8, d4, d2, d0]
    );

    await conn.query(
      `INSERT IGNORE INTO purchase_bill_items (purchase_bill_id, item_id, item_name, quantity, purchase_price, line_total) VALUES
      ('pur-1', 'item-1', 'Samsung Galaxy A15 OLED Folder OG', 25, 1620.00, 40500.00),
      ('pur-1', 'item-2', 'iPhone 13 Soft OLED Display Assembly', 10, 3200.00, 32000.00),
      ('pur-2', 'item-5', 'iPhone 11 Zero-Cycle High Cap Battery', 20, 630.00, 12600.00),
      ('pur-2', 'item-6', 'Samsung M31 / F41 6000mAh Battery OG', 20, 440.00, 8800.00),
      ('pur-3', 'item-10', '20W USB-C PD Fast Adapter (Box)', 50, 235.00, 11750.00),
      ('pur-3', 'item-11', '65W Type-C Braided Data Cable 1.2M', 100, 77.00, 7700.00),
      ('pur-4', 'item-1', 'Samsung Galaxy A15 OLED Folder OG', 10, 1650.00, 16500.00),
      ('pur-4', 'item-4', 'OnePlus Nord CE 3 Display Combo', 8, 2187.50, 17500.00),
      ('pur-5', 'item-12', '11D Edge-to-Edge Tempered Glass Pack', 200, 28.00, 5600.00)`
    );

    await conn.query(
      `INSERT IGNORE INTO purchase_batches (id, batch_code, item_id, shop_id, supplier_id, bill_number, purchase_date, purchase_time, quantity, purchase_price) VALUES
      ('pb-1', 'BATCH-101-A', 'item-1', 'shop-1', 'supp-1', 'PUR-2026-0101', ?, '10:30 AM', 25, 1620.00),
      ('pb-2', 'BATCH-101-B', 'item-2', 'shop-1', 'supp-1', 'PUR-2026-0101', ?, '10:30 AM', 10, 3200.00),
      ('pb-3', 'BATCH-102-A', 'item-5', 'shop-2', 'supp-2', 'PUR-2026-0102', ?, '02:15 PM', 20, 630.00),
      ('pb-4', 'BATCH-102-B', 'item-6', 'shop-2', 'supp-2', 'PUR-2026-0102', ?, '02:15 PM', 20, 440.00),
      ('pb-5', 'BATCH-103-A', 'item-10', 'shop-1', 'supp-3', 'PUR-2026-0103', ?, '11:45 AM', 50, 235.00),
      ('pb-6', 'BATCH-104-A', 'item-1', 'shop-1', 'supp-1', 'PUR-2026-0104', ?, '04:40 PM', 10, 1650.00),
      ('pb-7', 'BATCH-105-A', 'item-12', 'shop-2', 'supp-5', 'PUR-2026-0105', ?, '09:50 AM', 200, 28.00)`,
      [d8, d8, d8, d8, d4, d2, d0]
    );

    // 10. Sales Invoices (8 invoices spread Today / This Week / This Month across Shop A Wholesale & Shop B Retail/Repair)
    await conn.query(
      `INSERT IGNORE INTO sales_invoices (id, invoice_number, barcode_number, invoice_date, invoice_time, shop_id, customer_id, customer_name, customer_phone, price_mode, subtotal, total_discount, grand_total, cash_paid, upi_paid, bank_paid, card_paid, paid_amount, pending_amount, payment_status, status, notes, created_by) VALUES
      ('inv-1', 'INV-2026-0101', 'INV20260101', ?, '11:15 AM', 'shop-1', 'cust-1', 'Shree Ram Mobile Gallery', '9819011001', 'Wholesale', 29250.00, 750.00, 28500.00, 10000.00, 8500.00, 0.00, 0.00, 18500.00, 10000.00, 'Partial', 'Active', '15 pcs Samsung A15 wholesale lot', 'emp-admin'),
      ('inv-2', 'INV-2026-0102', 'INV20260102', ?, '03:20 PM', 'shop-2', 'cust-7', 'Rohan Deshmukh', '9870112233', 'Retail', 3200.00, 0.00, 3200.00, 1200.00, 2000.00, 0.00, 0.00, 3200.00, 0.00, 'Paid', 'Active', 'Retail walk-in display + tempered glass', 'emp-102'),
      ('inv-3', 'INV-2026-0103', 'INV20260103', ?, '12:40 PM', 'shop-1', 'cust-2', 'Metro Telecom World', '9821022002', 'Wholesale', 23800.00, 0.00, 23800.00, 0.00, 0.00, 15000.00, 0.00, 15000.00, 8800.00, 'Partial', 'Active', 'iPhone 13 OLED wholesale batch', 'emp-101'),
      ('inv-4', 'INV-2026-0104', 'INV20260104', ?, '05:10 PM', 'shop-2', 'cust-8', 'Priya Nair', '9820778899', 'Retail', 6650.00, 150.00, 6500.00, 0.00, 6500.00, 0.00, 0.00, 6500.00, 0.00, 'Paid', 'Active', 'Repair Bill for REP-2026-004 (iPhone 13 OLED + Battery)', 'emp-102'),
      ('inv-5', 'INV-2026-0105', 'INV20260105', ?, '01:05 PM', 'shop-1', 'cust-4', 'Patel Communication', '9867044004', 'Wholesale', 19400.00, 400.00, 19000.00, 5000.00, 0.00, 0.00, 0.00, 5000.00, 14000.00, 'Partial', 'Active', 'Mix chargers & display order', 'emp-admin'),
      ('inv-6', 'INV-2026-0106', 'INV20260106', ?, '06:25 PM', 'shop-2', 'cust-9', 'Sameer Kulkarni', '9765443322', 'Retail', 1849.00, 49.00, 1800.00, 1800.00, 0.00, 0.00, 0.00, 1800.00, 0.00, 'Paid', 'Active', '20W Charger + Cable + Glass', 'emp-102'),
      ('inv-7', 'INV-2026-0107', 'INV20260107', ?, '10:50 AM', 'shop-1', 'cust-6', 'Sagar Gadgets Hub', '9892066006', 'Wholesale', 26100.00, 0.00, 26100.00, 6100.00, 20000.00, 0.00, 0.00, 26100.00, 0.00, 'Paid', 'Active', 'Today dispatch wholesale order', 'emp-admin'),
      ('inv-8', 'INV-2026-0108', 'INV20260108', ?, '11:35 AM', 'shop-2', 'cust-11', 'Vikram Joshi', '9811887766', 'Retail', 4150.00, 0.00, 4150.00, 1500.00, 0.00, 0.00, 2650.00, 4150.00, 0.00, 'Paid', 'Active', 'Today counter retail billing', 'emp-102')`,
      [d8, d8, d4, d4, d2, d2, d0, d0]
    );

    await conn.query(
      `INSERT IGNORE INTO sales_invoice_items (invoice_id, item_id, item_name, sku, barcode, mrp, sale_price, cost_price_snapshot, quantity, unit, discount_percent, line_total) VALUES
      ('inv-1', 'item-1', 'Samsung Galaxy A15 OLED Folder OG', 'DSP-SAM-A15', '8901001000011', 3499.00, 1950.00, 1650.00, 15, 'Pcs', 2.56, 28500.00),
      ('inv-2', 'item-1', 'Samsung Galaxy A15 OLED Folder OG', 'DSP-SAM-A15', '8901001000011', 3499.00, 2750.00, 1650.00, 1, 'Pcs', 0.00, 2750.00),
      ('inv-2', 'item-12', '11D Edge-to-Edge Tempered Glass Pack', 'GLS-11D-MIX', '8901001000127', 299.00, 150.00, 28.00, 3, 'Box', 0.00, 450.00),
      ('inv-3', 'item-2', 'iPhone 13 Soft OLED Display Assembly', 'DSP-APL-13', '8901001000028', 6499.00, 3850.00, 3400.00, 4, 'Pcs', 0.00, 15400.00),
      ('inv-3', 'item-4', 'OnePlus Nord CE 3 Display Combo', 'DSP-ONP-CE3', '8901001000042', 4499.00, 2450.00, 2100.00, 3, 'Pcs', 0.00, 7350.00),
      ('inv-3', 'item-6', 'Samsung M31 / F41 6000mAh Battery OG', 'BAT-SAM-M31', '8901001000066', 1499.00, 525.00, 440.00, 2, 'Pcs', 0.00, 1050.00),
      ('inv-4', 'item-2', 'iPhone 13 Soft OLED Display Assembly', 'DSP-APL-13', '8901001000028', 6499.00, 5200.00, 3400.00, 1, 'Pcs', 0.00, 5200.00),
      ('inv-4', 'item-5', 'iPhone 11 Zero-Cycle High Cap Battery', 'BAT-APL-11', '8901001000059', 1899.00, 1450.00, 640.00, 1, 'Pcs', 10.34, 1300.00),
      ('inv-5', 'item-10', '20W USB-C PD Fast Adapter (Box)', 'ACC-PD-20W', '8901001000103', 999.00, 320.00, 240.00, 20, 'Box', 0.00, 6400.00),
      ('inv-5', 'item-1', 'Samsung Galaxy A15 OLED Folder OG', 'DSP-SAM-A15', '8901001000011', 3499.00, 1950.00, 1650.00, 6, 'Pcs', 0.00, 11700.00),
      ('inv-5', 'item-11', '65W Type-C Braided Data Cable 1.2M', 'ACC-CBL-65W', '8901001000110', 399.00, 110.00, 75.00, 12, 'Pcs', 29.00, 900.00),
      ('inv-6', 'item-10', '20W USB-C PD Fast Adapter (Box)', 'ACC-PD-20W', '8901001000103', 999.00, 600.00, 240.00, 2, 'Box', 0.00, 1200.00),
      ('inv-6', 'item-11', '65W Type-C Braided Data Cable 1.2M', 'ACC-CBL-65W', '8901001000110', 399.00, 300.00, 75.00, 2, 'Pcs', 0.00, 600.00),
      ('inv-7', 'item-1', 'Samsung Galaxy A15 OLED Folder OG', 'DSP-SAM-A15', '8901001000011', 3499.00, 1950.00, 1650.00, 8, 'Pcs', 0.00, 15600.00),
      ('inv-7', 'item-3', 'Redmi Note 12 5G Incell Folder', 'DSP-XIA-RN12', '8901001000035', 2299.00, 1180.00, 960.00, 5, 'Pcs', 0.00, 5900.00),
      ('inv-7', 'item-5', 'iPhone 11 Zero-Cycle High Cap Battery', 'BAT-APL-11', '8901001000059', 1899.00, 920.00, 640.00, 5, 'Pcs', 0.00, 4600.00),
      ('inv-8', 'item-4', 'OnePlus Nord CE 3 Display Combo', 'DSP-ONP-CE3', '8901001000042', 4499.00, 3400.00, 2100.00, 1, 'Pcs', 0.00, 3400.00),
      ('inv-8', 'item-12', '11D Edge-to-Edge Tempered Glass Pack', 'GLS-11D-MIX', '8901001000127', 299.00, 150.00, 28.00, 5, 'Box', 0.00, 750.00)`
    );

    // 11. Payments In & Payments Out (with visible notes)
    await conn.query(
      `INSERT IGNORE INTO payments (id, voucher_number, direction, shop_id, party_id, party_name, payment_method, amount, reference_utr, payment_date, notes, created_by) VALUES
      ('pay-1', 'REC-2026-0101', 'IN', 'shop-1', 'cust-1', 'Shree Ram Mobile Gallery', 'UPI', 7000.00, 'UTR43219876501', ?, 'Received against opening & INV-0101 dues', 'emp-admin'),
      ('pay-2', 'REC-2026-0102', 'IN', 'shop-1', 'cust-4', 'Patel Communication', 'Cash', 5000.00, 'CASH-REG-02', ?, 'Cash collected by delivery boy', 'emp-101'),
      ('pay-3', 'REC-2026-0103', 'IN', 'shop-2', 'cust-5', 'Kalyani Electronics', 'Bank Transfer', 3500.00, 'NEFT261211991', ?, 'Cleared old accessories balance', 'emp-102'),
      ('pay-4', 'PAY-2026-0101', 'OUT', 'shop-1', 'supp-1', 'Kesar Mobile Spares Pvt Ltd', 'Bank Transfer', 15000.00, 'RTGS882210045', ?, 'Partial settlement of PUR-2026-0101', 'emp-admin'),
      ('pay-5', 'PAY-2026-0102', 'OUT', 'shop-2', 'supp-4', 'Global IC & Flex House', 'UPI', 4000.00, 'UPI991002348', ?, 'Paid for IC kit batch', 'emp-admin')`,
      [d4, d2, d0, d2, d0]
    );

    // 12. Expenses (Shop A & Shop B, Cash + UPI)
    await conn.query(
      `INSERT IGNORE INTO expenses (id, expense_number, shop_id, category, amount, payment_method, expense_date, description, created_by) VALUES
      ('exp-1', 'EXP-2026-0101', 'shop-1', 'Shop Rent', 6500.00, 'Bank Transfer', ?, 'Weekly showroom rent share for Lamington Hub', 'emp-admin'),
      ('exp-2', 'EXP-2026-0102', 'shop-1', 'Courier & Transport', 1450.00, 'Cash', ?, 'Porter & BlueDart parcels dispatch', 'emp-101'),
      ('exp-3', 'EXP-2026-0103', 'shop-2', 'Electricity Bill', 2200.00, 'UPI', ?, 'Adani Electricity bill for Andheri Shop B', 'emp-admin'),
      ('exp-4', 'EXP-2026-0104', 'shop-2', 'Tea & Packaging', 650.00, 'Cash', ?, 'Counter tea, bubble wrap & anti-static bags', 'emp-102')`,
      [d8, d4, d2, d0]
    );

    // 13. Stock Transfers (Same Barcode Preserved)
    await conn.query(
      `INSERT IGNORE INTO stock_transfers (id, transfer_number, from_shop_id, to_shop_id, transfer_date, status, notes, created_by, received_at) VALUES
      ('trf-1', 'TRF-2026-0101', 'shop-1', 'shop-2', ?, 'Completed', 'Moved displays & batteries to Andheri branch', 'emp-admin', NOW()),
      ('trf-2', 'TRF-2026-0102', 'shop-1', 'shop-2', ?, 'In Transit', 'Today evening van dispatch for Shop B', 'emp-admin', NULL)`,
      [d4, d0]
    );
    await conn.query(
      `INSERT IGNORE INTO stock_transfer_items (transfer_id, item_id, barcode, quantity) VALUES
      ('trf-1', 'item-1', '8901001000011', 5),
      ('trf-1', 'item-5', '8901001000059', 6),
      ('trf-2', 'item-2', '8901001000028', 2)`
    );

    // 14. Cash Adjustments & Stock Adjustments
    await conn.query(
      `INSERT IGNORE INTO cash_adjustments (id, adjustment_number, shop_id, adjustment_type, amount, reason, notes, adjusted_by, adjusted_date) VALUES
      ('cadj-1', 'CADJ-2026-0101', 'shop-1', 'Increase', 10000.00, 'Owner Capital Added', 'Morning counter float top-up', 'Ankit Sharma', ?),
      ('cadj-2', 'CADJ-2026-0102', 'shop-2', 'Decrease', 2500.00, 'Personal Withdrawal', 'Owner drawing from Shop B cash drawer', 'Ankit Sharma', ?)`,
      [d4, d0]
    );

    await conn.query(
      `INSERT IGNORE INTO stock_adjustments (id, adjustment_number, shop_id, item_id, adjustment_type, quantity, reason, notes, adjusted_by, adjusted_date) VALUES
      ('sadj-1', 'SADJ-2026-0101', 'shop-1', 'item-12', 'Decrease', 5, 'Damaged', '5 glass pieces cracked during transit inspection', 'Ankit Sharma', ?)`,
      [d4]
    );

    // 15. Repair Jobs (Full New Schema: Brand, Model, No IMEI, Selected Issues, Parts, Priority, Statuses)
    await conn.query(
      `INSERT IGNORE INTO repair_jobs (id, ticket_number, job_date, shop_id, customer_name, customer_phone, brand, device_model, issue_description, issues_json, parts_json, priority, estimated_cost, advance_paid, final_amount, status, assigned_technician, billed_invoice_id, billed_invoice_number) VALUES
      ('rep-1', 'REP-2026-001', ?, 'shop-2', 'Rohan Deshmukh', '9870112233', 'Samsung', 'Galaxy A54 5G', 'Cracked / Broken Display, Touch / Ghost Touch Issue', ?, ?, 'Urgent', 3250.00, 1000.00, NULL, 'Pending', 'Neha Patel', NULL, ''),
      ('rep-2', 'REP-2026-002', ?, 'shop-2', 'Sameer Kulkarni', '9765443322', 'Xiaomi / Redmi', 'Redmi Note 12 5G', 'Charging Port / Flex Issue', ?, ?, 'Normal', 950.00, 300.00, NULL, 'In Progress', 'Neha Patel', NULL, ''),
      ('rep-3', 'REP-2026-003', ?, 'shop-2', 'Ayesha Khan', '9920556677', 'OnePlus', 'OnePlus 11R', 'Back Panel Replacement, Camera Glass / Module', ?, ?, 'High', 1850.00, 500.00, NULL, 'Ready for Pickup', 'Ankit Sharma', NULL, ''),
      ('rep-4', 'REP-2026-004', ?, 'shop-2', 'Priya Nair', '9820778899', 'Apple', 'iPhone 13', 'Cracked / Broken Display, Battery Draining / Swollen', ?, ?, 'Normal', 6500.00, 2000.00, 6500.00, 'Delivered', 'Ankit Sharma', 'inv-4', 'INV-2026-0104')`,
      [
        d0,
        JSON.stringify(['Cracked / Broken Display', 'Touch / Ghost Touch Issue']),
        JSON.stringify([{ itemId: 'item-1', itemName: 'Samsung Galaxy A15 OLED Folder OG', barcode: '8901001000011', quantity: 1, price: 2750 }]),
        d2,
        JSON.stringify(['Charging Port / Flex Issue', 'Charging IC check']),
        JSON.stringify([{ itemId: 'item-7', itemName: 'Redmi Note 10 Pro Type-C Sub Board', barcode: '8901001000073', quantity: 1, price: 450 }]),
        d2,
        JSON.stringify(['Back Panel Replacement', 'Camera Glass / Module']),
        JSON.stringify([]),
        d4,
        JSON.stringify(['Cracked / Broken Display', 'Battery Draining / Swollen']),
        JSON.stringify([
          { itemId: 'item-2', itemName: 'iPhone 13 Soft OLED Display Assembly', barcode: '8901001000028', quantity: 1, price: 5200 },
          { itemId: 'item-5', itemName: 'iPhone 11 Zero-Cycle High Cap Battery', barcode: '8901001000059', quantity: 1, price: 1450 },
        ]),
      ]
    );

    // 16. Sales Orders, Returns, Delivery Challans & Purchase Orders
    await conn.query(
      `INSERT IGNORE INTO sales_orders (id, order_number, order_date, delivery_date, customer_id, customer_name, shop_id, items_json, grand_total, advance_paid, status) VALUES
      ('so-1', 'SO-2026-0101', ?, ?, 'cust-1', 'Shree Ram Mobile Gallery', 'shop-1', ?, 19500.00, 5000.00, 'Confirmed'),
      ('so-2', 'SO-2026-0102', ?, ?, 'cust-2', 'Metro Telecom World', 'shop-1', ?, 12250.00, 0.00, 'Pending')`,
      [
        d2, d0, JSON.stringify([{ itemId: 'item-1', itemName: 'Samsung Galaxy A15 OLED Folder OG', quantity: 10, rate: 1950 }]),
        d0, daysAgo(-2), JSON.stringify([{ itemId: 'item-4', itemName: 'OnePlus Nord CE 3 Display Combo', quantity: 5, rate: 2450 }]),
      ]
    );

    await conn.query(
      `INSERT IGNORE INTO sales_returns (id, return_number, invoice_number, return_date, customer_id, customer_name, shop_id, items_json, total_refund, status) VALUES
      ('sr-1', 'SR-2026-0101', 'INV-2026-0105', ?, 'cust-4', 'Patel Communication', 'shop-1', ?, 1950.00, 'Approved')`,
      [d0, JSON.stringify([{ itemId: 'item-1', itemName: 'Samsung Galaxy A15 OLED Folder OG', quantity: 1, rate: 1950 }])]
    );

    await conn.query(
      `INSERT IGNORE INTO delivery_challans (id, challan_number, challan_date, customer_id, customer_name, shop_id, transporter, lr_number, items_json, status) VALUES
      ('dc-1', 'DC-2026-0101', ?, 'cust-2', 'Metro Telecom World', 'shop-1', 'Local Tempo Dispatch', 'LR-MH01-8841', ?, 'Dispatched')`,
      [d0, JSON.stringify([{ itemId: 'item-10', itemName: '20W USB-C PD Fast Adapter (Box)', quantity: 15, rate: 320 }])]
    );

    await conn.query(
      `INSERT IGNORE INTO purchase_orders (id, order_number, order_date, expected_date, supplier_id, supplier_name, shop_id, items_json, grand_total, status, is_received, notes) VALUES
      ('po-1', 'PO-2026-0101', ?, ?, 'supp-1', 'Kesar Mobile Spares Pvt Ltd', 'shop-1', ?, 21000.00, 'Pending', FALSE, 'Urgent OnePlus & Samsung displays')`,
      [d0, daysAgo(-3), JSON.stringify([{ itemId: 'item-4', itemName: 'OnePlus Nord CE 3 Display Combo', barcode: '8901001000042', quantity: 10, purchasePrice: 2100, total: 21000 }])]
    );

    await conn.query(
      `INSERT IGNORE INTO audit_logs (id, user_name, action, details, type, shop_id) VALUES
      ('act-1', 'Ankit Sharma', 'Generated Invoice INV-2026-0107', 'Wholesale dispatch to Sagar Gadgets Hub (₹26,100)', 'sales', 'shop-1'),
      ('act-2', 'Neha Patel', 'Generated Invoice INV-2026-0108', 'Retail counter billing for Vikram Joshi (₹4,150)', 'sales', 'shop-2'),
      ('act-3', 'Ankit Sharma', 'Repair REP-2026-003 Ready for Pickup', 'OnePlus 11R back panel job completed for Ayesha Khan', 'repair', 'shop-2'),
      ('act-4', 'Ankit Sharma', 'Stock Transfer TRF-2026-0101', 'Completed transfer of 11 units from Shop A to Shop B', 'transfer', 'shop-1')`
    );
  } finally {
    await conn.end();
  }

  await ensureSaasReady(true);
  await ensureRepairSeparationReady(true);
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isCli) {
  runSeed({ resetAll: true })
    .then(() => {
      console.log('MySQL schema initialized with realistic wholesale, retail & repairing dummy data!');
    })
    .catch((err) => {
      console.error('Database initialization failed:', err.message);
      process.exit(1);
    });
}
