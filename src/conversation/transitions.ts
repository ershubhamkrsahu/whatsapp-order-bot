import { ConversationState } from './states';

export const ALLOWED_TRANSITIONS: Record<ConversationState, ConversationState[]> = {
  [ConversationState.IDLE]: [ConversationState.BROWSING, ConversationState.TRACKING_ORDER],
  [ConversationState.BROWSING]: [ConversationState.VIEWING_CATEGORY, ConversationState.IDLE],
  [ConversationState.VIEWING_CATEGORY]: [
    ConversationState.VIEWING_PRODUCTS,
    ConversationState.BROWSING,
    ConversationState.IDLE,
  ],
  [ConversationState.VIEWING_PRODUCTS]: [
    ConversationState.CART_REVIEW,
    ConversationState.VIEWING_CATEGORY,
    ConversationState.IDLE,
  ],
  [ConversationState.CART_REVIEW]: [
    ConversationState.CHECKOUT,
    ConversationState.VIEWING_PRODUCTS,
    ConversationState.IDLE,
  ],
  [ConversationState.CHECKOUT]: [ConversationState.IDLE],
  [ConversationState.TRACKING_ORDER]: [ConversationState.IDLE],
};

export const canTransition = (
  currentState: ConversationState,
  nextState: ConversationState,
): boolean => {
  const allowed = ALLOWED_TRANSITIONS[currentState] || [];
  return allowed.includes(nextState);
};
