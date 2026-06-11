# 08. Event-Driven Architecture

## Overview
To achieve high performance and decouple domain boundaries, the backend utilizes an in-memory Event Bus. This ensures that the primary Request-Response cycle (the Webhook) returns instantly, while secondary side-effects (like sending HTTP requests to external APIs) happen asynchronously.

## Why Event-Driven?

Imagine the standard procedural flow for checkout:
1. Validate Cart
2. Update Database
3. **Send HTTP Request to WhatsApp API to say "Order Confirmed"**
4. Return 200 OK to Meta Webhook.

**The Problem:** Step 3 involves a network hop to Facebook's servers. If Facebook's API is experiencing latency and takes 4 seconds to respond, our entire webhook takes 4 seconds. Meta requires webhooks to respond rapidly; if we delay, Meta assumes failure and resends the webhook, causing duplicate orders.

**The Solution:**
1. Validate Cart
2. Update Database
3. Emit `ORDER_CREATED` event to memory.
4. Return 200 OK to Meta Webhook. (Completes in < 50ms).
5. *Background Thread:* The Event Bus catches `ORDER_CREATED` and safely executes the HTTP request to Facebook without blocking the main request cycle.

## Implementation: The Node.js `EventEmitter`

We use the native Node.js `events` module, creating a strongly-typed wrapper.

### The Singleton Event Bus
Located in `src/events/eventBus.ts`, we instantiate a singleton `EventEmitter` so it can be accessed globally across the application.

### Strongly Typed Events
To prevent "magic strings" and unhandled payloads, we define exact TypeScript interfaces for event payloads:

```typescript
export enum AppEvents {
  ORDER_CREATED = 'ORDER_CREATED',
  ORDER_STATUS_CHANGED = 'ORDER_STATUS_CHANGED',
  USER_REGISTERED = 'USER_REGISTERED'
}

export interface OrderStatusChangedPayload {
  orderId: string;
  userId: string;
  oldStatus: string;
  newStatus: string;
}
```

## The Listener Registry

In `src/events/index.ts`, we map Events to Handler functions. This acts as the central switchboard for background tasks.

```typescript
import { eventBus } from './eventBus';
import { handleOrderNotification } from '../handlers/notification.handler';

export function initializeEventHandlers() {
  eventBus.on(AppEvents.ORDER_STATUS_CHANGED, handleOrderNotification);
  // Future: eventBus.on(AppEvents.ORDER_CREATED, sendAnalyticsData);
}
```

## Decoupling Domains (The Real Power)

Beyond performance, the Event Bus enforces architectural purity.
- The `OrderService` handles database operations for Orders. It should know *nothing* about WhatsApp formatting or Meta API endpoints.
- If we decide tomorrow to also send SMS notifications via Twilio, we do not touch the `OrderService`. We simply add a new listener: `eventBus.on(AppEvents.ORDER_CREATED, sendTwilioSMS)`.
- This implements the **Open-Closed Principle** (SOLID): The system is open to extension (adding new listeners) but closed to modification (the OrderService doesn't change).

## Limitations & Production Scaling

### In-Memory Volatility
The native `EventEmitter` stores events in RAM. If the Node.js process crashes *after* the DB commits but *before* the WhatsApp message is sent, that event is lost forever.

### The Microservices Upgrade Path
For absolute enterprise reliability, the in-memory `EventEmitter` would be replaced by a durable message broker (e.g., **RabbitMQ**, **Kafka**, or **Redis Pub/Sub / BullMQ**). 
- If using RabbitMQ, the `eventBus.emit` function would be refactored to push a message onto a queue.
- Worker servers would pop messages off the queue and process them, ensuring retry mechanisms if the WhatsApp API is completely down.
- Because we have already wrapped our Event Bus in an abstraction, switching to RabbitMQ in the future requires changing code in exactly *one file* (`eventBus.ts`), leaving the entire rest of the application unchanged.
