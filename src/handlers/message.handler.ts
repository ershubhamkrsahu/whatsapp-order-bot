import { UserService } from '../services/user.service';
import { SessionService } from '../services/session.service';
import { ConversationEngine } from '../conversation/engine';
import { IdempotencyService } from '../services/idempotency/idempotency.service';
import { metricsService } from '../services/metrics.service';
import { BotResponse } from '../types/bot.types';
import { logger } from '../utils/logger';

export class MessageHandler {
  private userService = new UserService();
  private sessionService = new SessionService();
  private engine = new ConversationEngine();
  private idempotencyService = new IdempotencyService();

  public async handleIncomingMessage(
    messageId: string,
    phoneNumber: string,
    message: string,
  ): Promise<BotResponse | null> {
    // Check idempotency
    if (await this.idempotencyService.hasProcessed(messageId)) {
      logger.info(`Duplicate message ignored: ${messageId}`);
      metricsService.increment('duplicateMessages');
      return null; // Ignore processing
    }

    // Ensure user exists
    const user = await this.userService.findOrCreateUser(phoneNumber);

    // Get session
    const session = await this.sessionService.getSession(user.id);

    // Process through engine
    const response = await this.engine.process(phoneNumber, user.id, message, session);

    // Mark processed
    await this.idempotencyService.markProcessed(messageId);
    metricsService.increment('messagesProcessed');

    return response;
  }
}
