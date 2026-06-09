import { cache } from '../../cache';
import { logger } from '../../utils/logger';

export class IdempotencyService {
  private readonly TTL_SECONDS = 60; // 60 seconds

  private getKey(messageId: string): string {
    return `processed:${messageId}`;
  }

  public async hasProcessed(messageId: string): Promise<boolean> {
    return cache.exists(this.getKey(messageId));
  }

  public async markProcessed(messageId: string): Promise<void> {
    await cache.set(this.getKey(messageId), 'true', this.TTL_SECONDS);
  }
}
