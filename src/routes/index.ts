import { Router } from 'express';
import { healthCheck, databaseHealthCheck } from '../api/health';
import { webhookRoutes } from '../api/webhook';
import { adminRoutes } from '../api/admin';
import { devRoutes } from '../api/dev';

import { config } from '../config';

const router = Router();

const adminAuthMiddleware = (req: any, res: any, next: any) => {
  const apiKey = req.headers['x-api-key'];
  if (!config.ADMIN_API_KEY || apiKey !== config.ADMIN_API_KEY) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
};

router.get('/health', healthCheck);
router.get('/health/database', databaseHealthCheck);
router.use('/webhook', webhookRoutes);
router.use('/admin', adminAuthMiddleware, adminRoutes);

if (config.ENABLE_DEV_ROUTES || process.env.NODE_ENV === 'development') {
  router.use('/dev', devRoutes);
}

export const routes = router;
