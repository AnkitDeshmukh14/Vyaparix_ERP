import { pool } from '../config/db.js';
import { env } from '../config/env.js';

let repairReadyPromise = null;

export async function ensureRepairSeparationReady(force = false) {
  if (!force && repairReadyPromise) return repairReadyPromise;
  repairReadyPromise = (async () => {
    const dbName = env.db.database;

    // 1. Dedicated Repair Customers table (completely isolated from Retail / Wholesale Sales Customers)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS repair_customers (
        id VARCHAR(40) PRIMARY KEY,
        tenant_id VARCHAR(40) NOT NULL DEFAULT 'tenant-1',
        name VARCHAR(120) NOT NULL,
        phone VARCHAR(25) DEFAULT '',
        email VARCHAR(120) DEFAULT '',
        address TEXT,
        notes TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_rep_cust_tenant (tenant_id),
        INDEX idx_rep_cust_phone (phone)
      ) ENGINE=InnoDB
    `);

    // 2. Link repair_jobs -> repair_customers
    const [repCols] = await pool.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'repair_jobs' AND COLUMN_NAME = 'repair_customer_id'`,
      [dbName]
    );
    if (repCols.length === 0) {
      await pool.query(
        `ALTER TABLE repair_jobs ADD COLUMN repair_customer_id VARCHAR(40) NULL AFTER shop_id`
      ).catch(() => {});
    }

    // 3. Migrate any auto-added repair customers out of Sales customers table into repair_customers
    const [leakedCusts] = await pool.query(
      `SELECT * FROM customers WHERE notes LIKE 'Auto-added from Repair Ticket%'`
    ).catch(() => [[]]);
    for (const c of leakedCusts) {
      await pool.query(
        `INSERT IGNORE INTO repair_customers (id, tenant_id, name, phone, email, address, notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          `rcust-${c.id}`,
          c.tenant_id || 'tenant-1',
          c.name,
          c.phone || '',
          c.email || '',
          c.address || '',
          c.notes || '',
          c.created_at || new Date(),
        ]
      ).catch(() => {});
    }
    if (leakedCusts.length > 0) {
      await pool.query(`DELETE FROM customers WHERE notes LIKE 'Auto-added from Repair Ticket%'`).catch(() => {});
    }

    // 4. Backfill repair_customers from existing repair_jobs if missing
    const [jobs] = await pool.query(
      `SELECT id, tenant_id, customer_name, customer_phone FROM repair_jobs WHERE customer_name IS NOT NULL AND customer_name <> ''`
    ).catch(() => [[]]);
    for (const j of jobs) {
      const tId = j.tenant_id || 'tenant-1';
      const [found] = await pool.query(
        `SELECT id FROM repair_customers WHERE tenant_id = ? AND (LOWER(name) = LOWER(?) OR (? <> '' AND phone = ?)) LIMIT 1`,
        [tId, j.customer_name.trim(), j.customer_phone || '', j.customer_phone || '']
      );
      let rcId = found[0]?.id;
      if (!rcId) {
        rcId = `rcust-${j.id}`;
        await pool.query(
          `INSERT IGNORE INTO repair_customers (id, tenant_id, name, phone, notes)
           VALUES (?, ?, ?, ?, 'Repair Customer')`,
          [rcId, tId, j.customer_name.trim(), j.customer_phone || '']
        ).catch(() => {});
      }
      await pool.query(
        `UPDATE repair_jobs SET repair_customer_id = COALESCE(repair_customer_id, ?) WHERE id = ?`,
        [rcId, j.id]
      ).catch(() => {});
    }

    // 5. Normalize Sales Customers types strictly to 'Retail' and 'Wholesale' (remove 'Consumer' / 'Retailer' / 'Wholesaler')
    await pool.query(
      `ALTER TABLE customers MODIFY COLUMN customer_type VARCHAR(40) NOT NULL DEFAULT 'Retail'`
    ).catch(() => {});
    await pool.query(
      `UPDATE customers SET customer_type = 'Wholesale' WHERE customer_type IN ('Wholesaler', 'Corporate')`
    ).catch(() => {});
    await pool.query(
      `UPDATE customers SET customer_type = 'Retail' WHERE customer_type IN ('Retailer', 'Consumer')`
    ).catch(() => {});
  })();

  try {
    await repairReadyPromise;
  } catch (err) {
    repairReadyPromise = null;
    throw err;
  }
}
