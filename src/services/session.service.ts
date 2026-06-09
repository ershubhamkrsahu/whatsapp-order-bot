import { ConversationRepository } from '../repositories/conversation.repository';
import { ConversationSession } from '@prisma/client';
import { ConversationState } from '../conversation/states';
import { logger } from '../utils/logger';

export class SessionService {
  private repository: ConversationRepository;

  constructor() {
    this.repository = new ConversationRepository();
  }

  public async getSession(userId: string): Promise<ConversationSession> {
    let session = await this.repository.findByUserId(userId);
    if (!session) {
      session = await this.repository.createSession(userId);
    }
    return session;
  }

  public async updateState(
    userId: string,
    newState: ConversationState,
    currentMetadata?: any,
  ): Promise<void> {
    const session = await this.getSession(userId);
    const oldState = session.currentState;

    await this.repository.updateState(userId, newState, currentMetadata);

    logger.info(`[State Transition] User ${userId}: ${oldState} -> ${newState}`);
  }

  public async storeMetadata(userId: string, metadata: any): Promise<void> {
    const session = await this.getSession(userId);
    const currentMetadata = session.metadata ? JSON.parse(session.metadata) : {};

    const newMetadata = { ...currentMetadata, ...metadata };
    await this.repository.updateState(
      userId,
      session.currentState as ConversationState,
      newMetadata,
    );
  }
}
