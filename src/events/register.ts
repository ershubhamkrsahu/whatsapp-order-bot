import { registerCartHandlers } from './handlers/cart.handlers';
import { registerOrderHandlers } from './handlers/order.handlers';
import { logger } from '../utils/logger';

// Bootstrap all event handlers
registerCartHandlers();
registerOrderHandlers();

logger.info('Event handlers registered globally');
