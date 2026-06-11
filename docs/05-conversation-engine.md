# 05. Conversation Engine & State Machine

## Overview
The `ConversationEngine` is the heart of the application. WhatsApp is a stateless protocol (like HTTP). If a user types the number "2", the bot doesn't intrinsically know what "2" means. It could mean "Add 2 items", "Select Product ID 2", or "Navigate to Menu Option 2". 

To solve this, we implemented a **Finite State Machine (FSM)** backed by a persisted `ConversationSession`.

## The State Machine Architecture

### State Definitions
The system relies on explicit, strongly-typed states:
- `IDLE`: The user is not in an active flow. Any message here triggers the main menu or NLP intent parsing.
- `BROWSING_CATEGORIES`: User is selecting a food category.
- `VIEWING_PRODUCTS`: User is viewing products within a specific category.
- `AWAITING_QUANTITY`: User selected a product and must now input a valid number (1-10).
- `CART_REVIEW`: User is looking at their cart totals and choosing to add more items or checkout.
- `CHECKOUT_CONFIRMATION`: User is confirming their final total.

### State Transitions
State transitions are strictly controlled. You cannot transition from `IDLE` directly to `AWAITING_QUANTITY`.
The engine evaluates: `Current State` + `Incoming Payload` = `Next State` & `Action`.

**Example Flow:**
1. User is in `VIEWING_PRODUCTS`.
2. User taps button: `prod_9a2b`.
3. Action: Validate product exists. Store `selectedProductId: 9a2b` in session context.
4. Next State: Transition to `AWAITING_QUANTITY`.
5. Output: "How many would you like?"

## Session Management (`SessionService`)

Because Node.js instances are stateless (and could be load-balanced), state must be persisted externally.

- **Storage:** `ConversationSession` in PostgreSQL (or Redis in high-scale scenarios).
- **The Context Object:** Along with the string `state`, we store a JSON object called `context`.
  ```json
  {
    "categoryId": "uuid-123",
    "selectedProductId": "uuid-456",
    "page": 1,
    "cartId": "cart-888"
  }
  ```
- **Context Mutation:** When a user navigates to page 2 of a product list, we don't change the state (they are still in `VIEWING_PRODUCTS`), but we update the `context.page` to `2`.

## Global Commands

While the FSM restricts flow to prevent errors, users behave unpredictably. They might type "home" while in the middle of entering a quantity. 

The Engine intercepts **Global Commands** *before* passing the payload to the current state handler.
- **Commands:** `menu`, `home`, `cart`, `checkout`, `orders`, `cancel`.
- **Behavior:** If a global command is detected, the Engine forcefully resets the state and routes them appropriately. E.g., typing "cancel" clears the session context and sets state to `IDLE`.

## AI & Intent Parsing (NLP Fallback)

If a user is in the `IDLE` state and types free-form text instead of tapping a button (e.g., "I am hungry for a burger"), the system triggers the `AIShoppingService`.

1. **Intent Matching:** A rule-based NLP system (or LLM via API) parses the text.
2. **Keyword Extraction:** Identifies "burger".
3. **Database Lookup:** Searches the Product catalog for matches against the keyword.
4. **Dynamic State Override:** Instead of showing the main menu, the Engine dynamically transitions the user directly to `VIEWING_PRODUCTS`, passing the matched burger products in the payload.

### Why Rule-Based NLP?
While LLMs (like GPT-4) are powerful, they are too slow (2-5 seconds latency) and expensive for every single chat message. Furthermore, they are prone to hallucination. A fast, rule-based keyword extraction ensures deterministic, sub-10ms routing for 90% of use cases, falling back to complex AI only when explicitly requested.

## Error Handling & Fallbacks

- **Invalid Input:** If the user is in `AWAITING_QUANTITY` and types "apple", the engine catches the NaN validation error.
- **The Fallback:** It does *not* crash or change state. It remains in `AWAITING_QUANTITY` and replies: "Please enter a valid number between 1 and 10."
- **Dead Ends:** If the session state somehow becomes corrupted or unrecognized, the engine has a global `catch` that safely resets the user to `IDLE` and sends the Main Menu, ensuring the user is never permanently stuck.
