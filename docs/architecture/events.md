# Event Architecture

This document describes the event-driven architecture, idempotency layer, and smart cart management implemented in the WhatsApp Ordering Bot.

## Overview
To transition from a simple synchronous bot to a scalable, production-ready system, we utilize an Event Bus pattern. This decouples the core logic (`ConversationEngine`) from side effects such as sending notifications, updating analytics, or cleaning up abandoned carts.

## Components

### 1. Event Bus
The `EventBus` interface is implemented via `MemoryEventBus` (using Node.js `EventEmitter`). Events follow a standard payload structure:
```typescript
interface Event {
  id: string; // UUID
  eventName: string;
  timestamp: Date;
  payload: unknown;
}
```

### 2. Idempotency Layer
To prevent processing the same WhatsApp webhook multiple times, the `IdempotencyService` uses the cache to store `messageId`s with a TTL of 60 seconds. Any subsequent message with the same ID is ignored, and a metric is incremented.

### 3. Cart Lifecycle
The `CartService` stores carts in the memory cache with an explicit `expiresAt` property (30 minutes from the last update).
- When a cart is modified, `CartUpdated` is emitted.
- The `CartCleanupWorker` scans the cache every minute. If `Date.now() > expiresAt`, it deletes the cart and publishes a `CartAbandoned` event.

### 4. Order Timeline Lifecycle
The `OrderTimelineService` records every state change of an Order into `OrderStatusHistory`. 
When an order transitions state (e.g., `PENDING` -> `CONFIRMED`), the `OrderStatusChanged` event is published, allowing decoupled systems to react (e.g. sending a notification back to the user).

### 5. Observability (Metrics)
`MetricsService` captures in-memory counters for system health:
- `messagesProcessed`
- `duplicateMessages`
- `ordersCreated`
- `cartAbandoned`
Accessible via `GET /dev/metrics`.

## Future Migration Path
Currently, the system uses memory-based implementations (`MemoryCacheProvider`, `MemoryEventBus`, `MemoryQueueProvider`).
For a distributed production environment:
1. Swap `MemoryCacheProvider` with `RedisCacheProvider` (already implemented but inactive).
2. Swap `MemoryEventBus` and `MemoryQueueProvider` with a Redis/BullMQ implementation. The interfaces remain exactly the same, requiring zero changes to business logic or event handlers.
