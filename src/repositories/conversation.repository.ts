import { BaseRepository } from './base.repository';
import { ConversationSession, Prisma } from '@prisma/client';
import { ConversationState } from '../conversation/states';

export interface IConversationRepository {
  findByUserId(userId: string): Promise<ConversationSession | null>;
  updateState(
    userId: string,
    state: ConversationState,
    metadata?: Record<string, any>,
  ): Promise<ConversationSession>;
  createSession(userId: string): Promise<ConversationSession>;
}

export class ConversationRepository
  extends BaseRepository<ConversationSession>
  implements IConversationRepository
{
  public async findByUserId(userId: string): Promise<ConversationSession | null> {
    return this.prisma.conversationSession.findUnique({ where: { userId } });
  }

  public async updateState(
    userId: string,
    state: ConversationState,
    metadata?: Record<string, any>,
  ): Promise<ConversationSession> {
    const dataToUpdate: Prisma.ConversationSessionUpdateInput = {
      currentState: state,
      lastInteractionAt: new Date(),
    };

    if (metadata) {
      dataToUpdate.metadata = JSON.stringify(metadata);
    }

    return this.prisma.conversationSession.update({
      where: { userId },
      data: dataToUpdate,
    });
  }

  public async createSession(userId: string): Promise<ConversationSession> {
    return this.prisma.conversationSession.create({
      data: {
        userId,
        currentState: ConversationState.IDLE,
      },
    });
  }
}
