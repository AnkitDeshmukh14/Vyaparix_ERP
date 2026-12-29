import app from './app.js';
import { env } from './config/env.js';
import { pool } from './config/db.js';
import { ensureSaasReady } from './services/saasInit.js';
import { ensureRepairSeparationReady } from './services/repairSchema.js';

async function start() {
  try {
    await pool.query('SELECT 1');
    console.log(`Connected to MySQL database "${env.db.database}" at ${env.db.host}:${env.db.port}`);
    await ensureSaasReady();
    await ensureRepairSeparationReady();
    console.log('Database schema & repair isolation verified.');
  } catch (err) {
    console.error('Warning: MySQL connection/SaaS init failed:', err.message);
  }

  app.listen(env.port, '0.0.0.0', () => {
    console.log(`Vyaparix Common Backend (Web + Mobile) running on http://localhost:${env.port} (LAN 0.0.0.0:${env.port})`);
  });
}

start();
