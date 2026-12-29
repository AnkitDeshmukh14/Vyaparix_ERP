-- Vyaparix Mobile Parts & Repairing ERP — MySQL 8.0 Schema

CREATE DATABASE IF NOT EXISTS vyaparix_erp
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE vyaparix_erp;

-- 1. Shops / Branches
CREATE TABLE IF NOT EXISTS shops (
  id VARCHAR(40) PRIMARY KEY,
  code VARCHAR(20) NOT NULL UNIQUE,
  name VARCHAR(150) NOT NULL,
  city VARCHAR(80) DEFAULT '',
  address TEXT,
  phone VARCHAR(20) DEFAULT '',
  email VARCHAR(120) DEFAULT '',
  is_primary BOOLEAN DEFAULT FALSE,
  opening_cash DECIMAL(12,2) DEFAULT 0.00,
  opening_bank DECIMAL(12,2) DEFAULT 0.00,
  opening_upi DECIMAL(12,2) DEFAULT 0.00,
  status ENUM('Active', 'Inactive') DEFAULT 'Active',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 2. App Branding & Business Settings (Dynamic Logo & Software Name)
CREATE TABLE IF NOT EXISTS app_settings (
  id INT PRIMARY KEY DEFAULT 1,
  app_name VARCHAR(80) NOT NULL DEFAULT 'Vyaparix',
  app_badge VARCHAR(20) DEFAULT 'OS',
  app_subtitle VARCHAR(150) DEFAULT 'Business & Inventory ERP',
  logo_url LONGTEXT,
  business_name VARCHAR(150) NOT NULL DEFAULT 'Vyaparix Telecom Wholesale',
  trade_name VARCHAR(150) DEFAULT 'Vyaparix Mobile ERP',
  tagline VARCHAR(255) DEFAULT '',
  phone VARCHAR(20) DEFAULT '',
  email VARCHAR(120) DEFAULT '',
  website VARCHAR(150) DEFAULT '',
  address TEXT,
  invoice_prefix VARCHAR(30) DEFAULT 'INV-2026-',
  purchase_prefix VARCHAR(30) DEFAULT 'PUR-2026-',
  transfer_prefix VARCHAR(30) DEFAULT 'TRF-2026-',
  enable_split_payments BOOLEAN DEFAULT TRUE,
  enable_whatsapp_alerts BOOLEAN DEFAULT TRUE,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 3. Employees & Strictly 2-Role RBAC (Admin / Staff)
CREATE TABLE IF NOT EXISTS employees (
  id VARCHAR(40) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  mobile VARCHAR(20) DEFAULT '',
  email VARCHAR(120) DEFAULT '',
  username VARCHAR(60) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('Admin', 'Staff') NOT NULL DEFAULT 'Staff',
  assigned_shop_id VARCHAR(40),
  avatar_url LONGTEXT,
  status ENUM('Active', 'Inactive') NOT NULL DEFAULT 'Active',
  notes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_emp_shop FOREIGN KEY (assigned_shop_id) REFERENCES shops(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS employee_permissions (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  employee_id VARCHAR(40) NOT NULL,
  permission_key VARCHAR(80) NOT NULL,
  allowed BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE KEY uq_emp_perm (employee_id, permission_key),
  CONSTRAINT fk_perm_emp FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 4. Parties (Customers & Suppliers)
CREATE TABLE IF NOT EXISTS customers (
  id VARCHAR(40) PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  phone VARCHAR(20) DEFAULT '',
  email VARCHAR(120) DEFAULT '',
  address TEXT,
  customer_type ENUM('Retailer', 'Wholesaler', 'Corporate', 'Consumer') DEFAULT 'Retailer',
  opening_balance DECIMAL(12,2) DEFAULT 0.00,
  credit_limit DECIMAL(12,2) DEFAULT 50000.00,
  notes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_cust_phone (phone),
  INDEX idx_cust_name (name)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS suppliers (
  id VARCHAR(40) PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  phone VARCHAR(20) DEFAULT '',
  email VARCHAR(120) DEFAULT '',
  address TEXT,
  payment_terms VARCHAR(60) DEFAULT '15 Days Net',
  opening_balance DECIMAL(12,2) DEFAULT 0.00,
  notes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_supp_name (name)
) ENGINE=InnoDB;

-- 5. Categories, Units & Global Barcode Items (Wholesale + Retail Prices)
CREATE TABLE IF NOT EXISTS categories (
  id VARCHAR(40) PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE,
  description VARCHAR(255) DEFAULT '',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS units (
  id VARCHAR(40) PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  short_name VARCHAR(20) NOT NULL UNIQUE,
  precision_digits INT DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS items (
  id VARCHAR(40) PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  sku VARCHAR(80) NOT NULL UNIQUE,
  barcode VARCHAR(80) NOT NULL UNIQUE,
  category_id VARCHAR(40),
  brand VARCHAR(80) DEFAULT 'Generic',
  unit VARCHAR(20) DEFAULT 'Pcs',
  mrp DECIMAL(12,2) DEFAULT 0.00,
  wholesale_price DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  retail_price DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  purchase_price DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  min_wholesale_qty INT NOT NULL DEFAULT 1,
  min_stock INT DEFAULT 5,
  description TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_item_cat FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL,
  INDEX idx_item_name (name)
) ENGINE=InnoDB;

-- Per-Shop Stock (linked to single global item & barcode)
CREATE TABLE IF NOT EXISTS shop_inventory (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  shop_id VARCHAR(40) NOT NULL,
  item_id VARCHAR(40) NOT NULL,
  quantity INT NOT NULL DEFAULT 0,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_shop_item (shop_id, item_id),
  CONSTRAINT fk_inv_shop FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE,
  CONSTRAINT fk_inv_item FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS purchase_batches (
  id VARCHAR(40) PRIMARY KEY,
  batch_code VARCHAR(60) NOT NULL UNIQUE,
  item_id VARCHAR(40) NOT NULL,
  shop_id VARCHAR(40) NOT NULL,
  supplier_id VARCHAR(40),
  bill_number VARCHAR(60) DEFAULT '',
  purchase_date DATE NOT NULL,
  purchase_time VARCHAR(20) DEFAULT '',
  quantity INT NOT NULL,
  purchase_price DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_batch_item FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE,
  CONSTRAINT fk_batch_shop FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 6. Stock Transfers & Adjustments
CREATE TABLE IF NOT EXISTS stock_transfers (
  id VARCHAR(40) PRIMARY KEY,
  transfer_number VARCHAR(60) NOT NULL UNIQUE,
  from_shop_id VARCHAR(40) NOT NULL,
  to_shop_id VARCHAR(40) NOT NULL,
  transfer_date DATE NOT NULL,
  status ENUM('In Transit', 'Completed', 'Cancelled') DEFAULT 'In Transit',
  notes TEXT,
  created_by VARCHAR(40),
  received_at DATETIME NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_trf_from FOREIGN KEY (from_shop_id) REFERENCES shops(id),
  CONSTRAINT fk_trf_to FOREIGN KEY (to_shop_id) REFERENCES shops(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS stock_transfer_items (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  transfer_id VARCHAR(40) NOT NULL,
  item_id VARCHAR(40) NOT NULL,
  barcode VARCHAR(80) NOT NULL,
  quantity INT NOT NULL,
  CONSTRAINT fk_trf_parent FOREIGN KEY (transfer_id) REFERENCES stock_transfers(id) ON DELETE CASCADE,
  CONSTRAINT fk_trf_item FOREIGN KEY (item_id) REFERENCES items(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS stock_adjustments (
  id VARCHAR(40) PRIMARY KEY,
  adjustment_number VARCHAR(60) NOT NULL UNIQUE,
  shop_id VARCHAR(40) NOT NULL,
  item_id VARCHAR(40) NOT NULL,
  adjustment_type ENUM('Increase', 'Decrease') NOT NULL,
  quantity INT NOT NULL,
  reason VARCHAR(120) NOT NULL,
  notes TEXT,
  adjusted_by VARCHAR(120),
  adjusted_date DATE NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_adj_shop FOREIGN KEY (shop_id) REFERENCES shops(id),
  CONSTRAINT fk_adj_item FOREIGN KEY (item_id) REFERENCES items(id)
) ENGINE=InnoDB;

-- 7. Sales Invoices (Tax-Free, Wholesale/Retail Tier, Split Payments)
CREATE TABLE IF NOT EXISTS sales_invoices (
  id VARCHAR(40) PRIMARY KEY,
  invoice_number VARCHAR(60) NOT NULL UNIQUE,
  barcode_number VARCHAR(60) NOT NULL UNIQUE,
  invoice_date DATE NOT NULL,
  invoice_time VARCHAR(20) DEFAULT '',
  shop_id VARCHAR(40) NOT NULL,
  customer_id VARCHAR(40),
  customer_name VARCHAR(150) NOT NULL,
  customer_phone VARCHAR(20) DEFAULT '',
  price_mode ENUM('Wholesale', 'Retail') DEFAULT 'Wholesale',
  subtotal DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  total_discount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  grand_total DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  cash_paid DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  upi_paid DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  bank_paid DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  card_paid DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  paid_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  pending_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  payment_status ENUM('Paid', 'Partial', 'Unpaid') DEFAULT 'Unpaid',
  status ENUM('Active', 'Cancelled') DEFAULT 'Active',
  notes TEXT,
  created_by VARCHAR(40),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_inv_shop_tx FOREIGN KEY (shop_id) REFERENCES shops(id),
  INDEX idx_inv_date (shop_id, invoice_date)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sales_invoice_items (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  invoice_id VARCHAR(40) NOT NULL,
  item_id VARCHAR(40),
  item_name VARCHAR(200) NOT NULL,
  sku VARCHAR(80) DEFAULT '',
  barcode VARCHAR(80) DEFAULT '',
  mrp DECIMAL(12,2) DEFAULT 0.00,
  sale_price DECIMAL(12,2) NOT NULL,
  cost_price_snapshot DECIMAL(12,2) DEFAULT 0.00,
  quantity INT NOT NULL DEFAULT 1,
  unit VARCHAR(20) DEFAULT 'Pcs',
  discount_percent DECIMAL(5,2) DEFAULT 0.00,
  line_total DECIMAL(12,2) NOT NULL,
  CONSTRAINT fk_si_parent FOREIGN KEY (invoice_id) REFERENCES sales_invoices(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 8. Purchase Bills
CREATE TABLE IF NOT EXISTS purchase_bills (
  id VARCHAR(40) PRIMARY KEY,
  bill_number VARCHAR(60) NOT NULL UNIQUE,
  bill_date DATE NOT NULL,
  shop_id VARCHAR(40) NOT NULL,
  supplier_id VARCHAR(40),
  supplier_name VARCHAR(150) NOT NULL,
  grand_total DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  cash_paid DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  upi_paid DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  bank_paid DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  card_paid DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  cheque_paid DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  paid_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  pending_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  payment_method VARCHAR(40) DEFAULT 'Bank Transfer',
  payment_status ENUM('Paid', 'Partial', 'Unpaid') DEFAULT 'Unpaid',
  status ENUM('Active', 'Cancelled') DEFAULT 'Active',
  notes TEXT,
  created_by VARCHAR(40),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pb_shop FOREIGN KEY (shop_id) REFERENCES shops(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS purchase_bill_items (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  purchase_bill_id VARCHAR(40) NOT NULL,
  item_id VARCHAR(40) NOT NULL,
  item_name VARCHAR(200) NOT NULL,
  quantity INT NOT NULL,
  purchase_price DECIMAL(12,2) NOT NULL,
  line_total DECIMAL(12,2) NOT NULL,
  CONSTRAINT fk_pbi_parent FOREIGN KEY (purchase_bill_id) REFERENCES purchase_bills(id) ON DELETE CASCADE,
  CONSTRAINT fk_pbi_item FOREIGN KEY (item_id) REFERENCES items(id)
) ENGINE=InnoDB;

-- 9. Payments In / Out, Cash Adjustments & Expenses
CREATE TABLE IF NOT EXISTS payments (
  id VARCHAR(40) PRIMARY KEY,
  voucher_number VARCHAR(60) NOT NULL UNIQUE,
  direction ENUM('IN', 'OUT') NOT NULL,
  shop_id VARCHAR(40) NOT NULL,
  party_id VARCHAR(40),
  party_name VARCHAR(150) NOT NULL,
  payment_method ENUM('Cash', 'UPI', 'Bank Transfer', 'Card', 'Cheque') NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  reference_utr VARCHAR(100) DEFAULT '',
  payment_date DATE NOT NULL,
  notes TEXT,
  created_by VARCHAR(40),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pay_shop FOREIGN KEY (shop_id) REFERENCES shops(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cash_adjustments (
  id VARCHAR(40) PRIMARY KEY,
  adjustment_number VARCHAR(60) NOT NULL UNIQUE,
  shop_id VARCHAR(40) NOT NULL,
  adjustment_type ENUM('Increase', 'Decrease') NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  reason VARCHAR(120) NOT NULL,
  notes TEXT,
  adjusted_by VARCHAR(120),
  adjusted_date DATE NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_cadj_shop FOREIGN KEY (shop_id) REFERENCES shops(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS expenses (
  id VARCHAR(40) PRIMARY KEY,
  expense_number VARCHAR(60) NOT NULL UNIQUE,
  shop_id VARCHAR(40) NOT NULL,
  category VARCHAR(80) NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  payment_method ENUM('Cash', 'UPI', 'Bank Transfer', 'Card') NOT NULL,
  expense_date DATE NOT NULL,
  description TEXT,
  created_by VARCHAR(40),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_exp_shop FOREIGN KEY (shop_id) REFERENCES shops(id)
) ENGINE=InnoDB;

-- 10. Mobile Repairing & Service Desk (with Device Photo & Billed Invoice Link)
CREATE TABLE IF NOT EXISTS repair_jobs (
  id VARCHAR(40) PRIMARY KEY,
  ticket_number VARCHAR(60) NOT NULL UNIQUE,
  job_date DATE NOT NULL,
  shop_id VARCHAR(40) NOT NULL,
  customer_name VARCHAR(150) NOT NULL,
  customer_phone VARCHAR(20) DEFAULT '',
  brand VARCHAR(80) DEFAULT '',
  device_model VARCHAR(150) NOT NULL,
  imei_or_serial VARCHAR(80) DEFAULT '',
  issue_description TEXT NOT NULL,
  issues_json JSON,
  parts_json JSON,
  priority ENUM('Low', 'Normal', 'High', 'Urgent') DEFAULT 'Normal',
  estimated_cost DECIMAL(12,2) DEFAULT 0.00,
  advance_paid DECIMAL(12,2) DEFAULT 0.00,
  final_amount DECIMAL(12,2) NULL,
  status ENUM('Pending', 'In Progress', 'Ready for Pickup', 'Delivered', 'Cancelled') DEFAULT 'Pending',
  assigned_technician VARCHAR(120) DEFAULT '',
  device_image LONGTEXT,
  billed_invoice_id VARCHAR(40) NULL,
  billed_invoice_number VARCHAR(60) DEFAULT '',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_rep_shop FOREIGN KEY (shop_id) REFERENCES shops(id)
) ENGINE=InnoDB;

-- 11. Sales Orders, Returns, Delivery Challans, Purchase Orders & Audit Logs
CREATE TABLE IF NOT EXISTS sales_orders (
  id VARCHAR(40) PRIMARY KEY,
  order_number VARCHAR(60) NOT NULL UNIQUE,
  order_date DATE NOT NULL,
  delivery_date DATE NULL,
  customer_id VARCHAR(40),
  customer_name VARCHAR(150) NOT NULL,
  shop_id VARCHAR(40) NOT NULL DEFAULT 'shop-1',
  items_json JSON,
  grand_total DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  advance_paid DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  status VARCHAR(40) NOT NULL DEFAULT 'Pending',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sales_returns (
  id VARCHAR(40) PRIMARY KEY,
  return_number VARCHAR(60) NOT NULL UNIQUE,
  invoice_number VARCHAR(60) DEFAULT '',
  return_date DATE NOT NULL,
  customer_id VARCHAR(40),
  customer_name VARCHAR(150) NOT NULL,
  shop_id VARCHAR(40) NOT NULL DEFAULT 'shop-1',
  items_json JSON,
  total_refund DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  status VARCHAR(40) DEFAULT 'Approved',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS delivery_challans (
  id VARCHAR(40) PRIMARY KEY,
  challan_number VARCHAR(60) NOT NULL UNIQUE,
  challan_date DATE NOT NULL,
  customer_id VARCHAR(40),
  customer_name VARCHAR(150) NOT NULL,
  shop_id VARCHAR(40) NOT NULL DEFAULT 'shop-1',
  transporter VARCHAR(120) DEFAULT '',
  lr_number VARCHAR(80) DEFAULT '',
  items_json JSON,
  status VARCHAR(40) DEFAULT 'Dispatched',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS purchase_orders (
  id VARCHAR(40) PRIMARY KEY,
  order_number VARCHAR(60) NOT NULL UNIQUE,
  order_date DATE NOT NULL,
  expected_date DATE NULL,
  supplier_id VARCHAR(40),
  supplier_name VARCHAR(150) NOT NULL,
  shop_id VARCHAR(40) NOT NULL DEFAULT 'shop-1',
  items_json JSON,
  grand_total DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  status VARCHAR(40) NOT NULL DEFAULT 'Pending',
  is_received BOOLEAN DEFAULT FALSE,
  notes TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS audit_logs (
  id VARCHAR(40) PRIMARY KEY,
  timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
  user_name VARCHAR(120) NOT NULL,
  action VARCHAR(255) NOT NULL,
  details TEXT,
  type VARCHAR(40) DEFAULT 'general',
  shop_id VARCHAR(40) DEFAULT 'all'
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS password_reset_security (
  employee_id VARCHAR(40) PRIMARY KEY,
  failed_current_attempts INT NOT NULL DEFAULT 0,
  otp_date DATE NULL,
  daily_email_otp_count INT NOT NULL DEFAULT 0,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_prs_emp FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
) ENGINE=InnoDB;
