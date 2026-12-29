import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import authRoutes from './routes/auth.routes.js';
import settingsRoutes from './routes/settings.routes.js';
import shopsRoutes from './routes/shops.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js';
import itemsRoutes from './routes/items.routes.js';
import partiesRoutes from './routes/parties.routes.js';
import salesRoutes from './routes/sales.routes.js';
import purchasesRoutes from './routes/purchases.routes.js';
import stockOpsRoutes from './routes/stockOps.routes.js';
import paymentsRoutes from './routes/payments.routes.js';
import repairsRoutes from './routes/repairs.routes.js';
import reportsRoutes from './routes/reports.routes.js';
import employeesRoutes from './routes/employees.routes.js';
import bootstrapRoutes from './routes/bootstrap.routes.js';
// [SAAS FEATURE COMMENTED FOR SINGLE-OWNER MODE]
// import saasRoutes from './routes/saas.routes.js';
import { errorHandler } from './middlewares/error.middleware.js';
import { sendSuccess, sendError } from './utils/response.js';

const app = express();

app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(cors());
app.use(express.json({ limit: '10mb' }));

app.get('/health', (_req, res) => {
  return sendSuccess(res, { service: 'vyaparix-backend', status: 'running' }, 'API healthy');
});

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/settings', settingsRoutes);
app.use('/api/v1/shops', shopsRoutes);
app.use('/api/v1/dashboard', dashboardRoutes);
app.use('/api/v1/items', itemsRoutes);
app.use('/api/v1/parties', partiesRoutes);
app.use('/api/v1/sales', salesRoutes);
app.use('/api/v1/purchases', purchasesRoutes);
app.use('/api/v1/stock', stockOpsRoutes);
app.use('/api/v1/payments', paymentsRoutes);
app.use('/api/v1/repairs', repairsRoutes);
app.use('/api/v1/reports', reportsRoutes);
app.use('/api/v1/employees', employeesRoutes);
app.use('/api/v1/bootstrap', bootstrapRoutes);
// [SAAS FEATURE COMMENTED FOR SINGLE-OWNER MODE]
// app.use('/api/v1/saas', saasRoutes);

app.use((_req, res) => sendError(res, 'API route not found', 404));
app.use(errorHandler);

export default app;
