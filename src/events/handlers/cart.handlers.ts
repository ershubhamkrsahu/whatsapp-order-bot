import { eventBus, CartUpdatedEvent, CartAbandonedEvent } from '../index';
import { logger } from '../../utils/logger';
import { metricsService } from '../../services/metrics.service';

export const registerCartHandlers = () => {
  eventBus.subscribe('CartUpdated', async (event) => {
    const payload = (event as CartUpdatedEvent).payload;
    logger.info(
      `Cart updated for ${payload.phoneNumber} - Total: $${payload.totalAmount} (${payload.itemCount} items)`,
    );
  });

  eventBus.subscribe('CartAbandoned', async (event) => {
    const payload = (event as CartAbandonedEvent).payload;
    logger.info(`Cart abandoned by ${payload.phoneNumber}`);
    metricsService.increment('cartAbandoned');
  });
};
