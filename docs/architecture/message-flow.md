# WhatsApp Message Architecture Flow

This document maps out the lifecycle of a message traveling from a user's WhatsApp client to the Commerce Engine, and back to the user.

## The Flow

```mermaid
sequenceDiagram
    participant User as WhatsApp User
    participant Meta as Meta Cloud API
    participant Webhook as Webhook Controller
    participant Engine as ConversationEngine
    participant Formatter as WhatsappFormatter
    participant Client as WhatsappClient

    User->>Meta: Sends Message
    Meta->>Webhook: POST /webhook
    Webhook->>Webhook: Parse payload (text/button/list)
    Webhook->>Engine: Normalized (phone, text)
    Note over Engine: Handles State (Cart/Checkout)
    Engine-->>Webhook: BotResponse (text, buttons)
    Webhook->>Formatter: formatPayload(BotResponse)
    Note over Formatter: Maps 1-3 buttons to "button", 4+ to "list"
    Formatter-->>Webhook: Meta API JSON
    Webhook->>Client: sendPayload(JSON)
    Client->>Meta: POST /messages
    Meta->>User: Displays UI Message
```

## Key Components

1. **Webhook Normalization**: `src/api/webhook/index.ts` automatically parses both plain text messages and interactive replies (`button_reply.id` and `list_reply.id`), handing a clean string to the engine.
2. **Idempotency Protection**: Built natively into `MessageHandler`, protecting the `ConversationEngine` from duplicated webhooks sent by Meta during network retries.
3. **Dynamic Formatting**: `src/integrations/whatsapp/formatter.ts` calculates the length of options provided by the `ConversationEngine`. Due to Meta's UI constraints:
    - 0 options = Plain text message
    - 1-3 options = Standard Buttons
    - 4+ options = List Selection UI
4. **Decoupled Business Logic**: The `ConversationEngine` is completely completely blind to WhatsApp. It responds in its own generic `BotResponse` format, allowing the system to easily support Telegram or Web Chat in the future.
