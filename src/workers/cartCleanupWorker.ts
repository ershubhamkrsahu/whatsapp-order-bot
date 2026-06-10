import { cache } from '../cache';
import { eventBus } from '../events';
import { v4 as uuidv4 } from 'uuid';
import { logger } from '../utils/logger';

export class CartCleanupWorker {
  private intervalId?: NodeJS.Timeout;

  public start() {
    // Run every minute
    this.intervalId = setInterval(() => this.cleanup(), 60000);
    logger.info('Cart cleanup worker started');
  }

  public stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
    }
    logger.info('Cart cleanup worker stopped');
  }

  private async cleanup() {
    try {
      const keys = await cache.keys('cart:*');
      for (const key of keys) {
        const data = await cache.get(key);
        if (data) {
          try {
            const cart = JSON.parse(data);
            const expiresAt = new Date(cart.expiresAt).getTime();
            if (expiresAt < Date.now()) {
              // Cart has expired
              const phoneNumber = cart.phoneNumber;

              await cache.delete(key);
              logger.info(`Cart expired for user: ${phoneNumber}`);

              await eventBus.publish({
                id: uuidv4(),
                eventName: 'CartAbandoned',
                timestamp: new Date(),
                payload: { phoneNumber },
              });
            }
          } catch (e) {
            logger.error(`Error parsing cart data for key ${key}`, e);
          }
        }
      }
    } catch (error) {
      logger.error('Error running cart cleanup:', error);
    }
  }
}
