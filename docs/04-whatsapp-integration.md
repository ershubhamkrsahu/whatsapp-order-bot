# 04. WhatsApp Integration & Message Lifecycle

## Overview
The platform treats WhatsApp entirely as a UI layer. The Meta Cloud API acts as the bridge between the customer's phone and our backend. Our integration is built to be resilient, dealing with Meta's strict rate limits, 24-hour service windows, and unpredictable webhook delivery times.

## The Webhook Endpoint (`/api/webhook`)

### 1. Verification (GET)
When configuring the webhook in the Meta Developer Dashboard, Meta sends a `GET` request containing a `hub.challenge` and `hub.verify_token`.
- **Implementation:** The `WebhookController` checks if `hub.verify_token` matches our `VERIFY_TOKEN` environment variable. If so, it returns the integer provided in `hub.challenge`. This is a one-time security handshake.

### 2. Payload Reception (POST)
When a user sends a message, Meta sends a POST request.
- **Payload Shape:** Meta payloads are heavily nested JSON objects. A single payload can theoretically contain multiple entries and multiple messages, though in practice it is usually 1:1.
- **Validation:** We use `Zod` to validate the incoming payload structure. If the structure is malformed, we throw an error but still return a `200 OK` to Meta to prevent retry loops.

## Message Handling & Parsing

The `MessageHandler` is responsible for extracting the actual user intent from Meta's nested payload.

### Supported Message Types
1. **Text Messages:** Extracted from `entry[0].changes[0].value.messages[0].text.body`. Passed to the AI/NLP engine or interpreted as raw commands.
2. **Interactive Button Replies:** Extracted from `interactive.button_reply.id`. We map the `id` (e.g., `cmd_checkout`) directly to a state transition event.
3. **Interactive List Replies:** Extracted from `interactive.list_reply.id`. Used when presenting more than 3 options (e.g., viewing 10 products in a category).

### Normalization
The `MessageHandler` normalizes these disparate types into a unified `BotMessage` interface:
```typescript
interface BotMessage {
  id: string; // The Meta message ID
  from: string; // User's phone number
  type: 'text' | 'button' | 'list';
  content: string; // The text body or the button/list ID payload
  timestamp: string;
}
```
This normalization ensures the `ConversationEngine` never has to deal with Meta-specific JSON structures.

## Outbound Messaging (`WhatsAppFormatter`)

When the Engine decides what to say, it passes raw data to the `WhatsAppFormatter`. The formatter applies strict UI rules defined by Meta.

### The UI Rule
- **1-3 Options -> Button Message:** If the bot needs to ask "Confirm or Cancel?", it formats this as a Button message. Buttons are high-conversion because they require one tap.
- **4-10 Options -> List Message:** If the user is selecting from 5 categories, we format this as a List Message (a dropdown menu in WhatsApp). 
- **Formatting Constraints:**
  - Button titles: Max 20 characters.
  - List descriptions: Max 72 characters.
  - If a product name is >20 chars, the formatter automatically truncates it with an ellipsis (`...`) to prevent Meta's API from rejecting the outbound HTTP request with a 400 error.

### Sending the Message (`WhatsAppIntegrationService`)
- The payload is sent via a POST request to `https://graph.facebook.com/v18.0/{PHONE_ID}/messages`.
- **Authentication:** Requires a Bearer token (`WHATSAPP_TOKEN`).
- **Async Execution:** As noted in the architecture, this POST request is *always* fired asynchronously (often via the Event Bus) so it doesn't block the incoming Webhook's `200 OK` response.

## Security & Reliability

### 1. Webhook Signatures
Meta includes an `X-Hub-Signature-256` header. We compute a SHA256 HMAC of the raw request body using our App Secret. If the computed hash doesn't match the header, the request is instantly rejected with a `403 Forbidden`. This guarantees the request originated from Meta.

### 2. Idempotency Layer
Meta expects a `200 OK` within seconds. If our server is under heavy load and takes 5 seconds, Meta will assume failure and send the exact same webhook again.
- **Solution:** Redis-backed Idempotency.
- We extract the `messages[0].id` (e.g., `wamid.HBg...`).
- We attempt to `SETNX` (Set if Not eXists) this ID in Redis with a 24-hour TTL.
- If `SETNX` returns 0 (key already exists), this is a duplicate. We immediately `return res.status(200).send('Duplicate')` without touching the database or state machine.

### 3. The 24-Hour Rule
Meta imposes a strict customer service window. We can only send free-form messages to a user within 24 hours of their last incoming message.
- If we need to send a `DELIVERED` notification 25 hours later, we would be forced to use a pre-approved Meta Template Message. In this system, we assume delivery happens within 24 hours to keep the architecture focused on the conversational flow, but the code structure is designed to cleanly swap to Template Messages via the `WhatsAppFormatter` if necessary.
