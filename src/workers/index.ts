import { queue } from '../queue';
import { logger } from '../utils/logger';
import { CartCleanupWorker } from './cartCleanupWorker';

export const cartCleanupWorker = new CartCleanupWorker();

export const startWorkers = async () => {
  await queue.subscribe('incomingMessages', async (job) => {
    logger.info(`Processing incoming message job: ${job.name}`);
    // No business logic yet
  });

  await queue.subscribe('notifications', async (job) => {
    logger.info(`Processing notification job: ${job.name}`);
    // No business logic yet
  });

  cartCleanupWorker.start();
  logger.info('Workers started successfully');
};

export const stopWorkers = async () => {
  cartCleanupWorker.stop();
};
