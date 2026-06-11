# 09. Notification System

## Overview
The Notification System sits downstream of the Event Bus. Its sole responsibility is to translate internal application state changes into human-readable messages and deliver them via the Meta WhatsApp Cloud API.

## Architecture & Flow

The process is strictly unidirectional:
`Admin Action -> OrderService -> Event Bus -> NotificationHandler -> WhatsAppFormatter -> Meta API -> Customer`

### 1. The Trigger
An external action triggers a state change. Usually, this is an Admin Dashboard interacting with the secured `/api/admin/orders/:id/status` endpoint, requesting an order move from `PENDING` to `PREPARING`.

### 2. The Service Layer
The `OrderService.updateStatus()` function executes.
It updates PostgreSQL and writes the `OrderStatusHistory` row inside a transaction.
Upon success, it calls:
```typescript
eventBus.emit(AppEvents.ORDER_STATUS_CHANGED, {
  userId: order.userId,
  orderNumber: order.orderNumber,
  newStatus: order.status
});
```

### 3. The Notification Handler
Located in `src/handlers/notification.handler.ts`. This file is registered as a listener to the Event Bus.

The Handler receives the payload and acts as a Translator.
It maps the internal `newStatus` enum to a localized, friendly string:
- `PENDING` -> "Your order is confirmed and sent to the kitchen."
- `PREPARING` -> "The chef is currently preparing your meal."
- `SHIPPED` -> "Your order is out for delivery!"
- `DELIVERED` -> "Enjoy your meal!"

### 4. Delivery
The string is passed to `WhatsAppFormatter.formatText()` and dispatched via `WhatsAppIntegrationService.sendMessage()`.

## Template Messages vs Session Messages

### Session Messages
Meta allows standard, free-form text messages (Session Messages) to be sent *only* if the user has sent a message to the bot within the last 24 hours.
Because food ordering typically concludes within an hour, we safely assume all `ORDER_STATUS_CHANGED` events happen well within the 24-hour customer service window, allowing us to send simple text strings.

### Template Messages (Future Proofing)
If an order is scheduled for delivery 3 days later, a standard session message will be rejected by Meta with a `400 Bad Request` error (Error #131047: Re-engagement window expired).
To bypass this, we would need to use pre-approved Template Messages. The Notification Handler is designed so that you can simply swap `WhatsAppFormatter.formatText` with `WhatsAppFormatter.formatTemplate('delivery_update', [orderNumber])` without altering the core logic.

## Error Handling & Resiliency

Because notifications happen asynchronously on the Event Bus, if `WhatsAppIntegrationService` throws an error (e.g., Meta API is down, or Auth token expired):
1. The error is caught by a `try/catch` block inside the NotificationHandler.
2. The error is logged to `Winston` (our logger) as an `error` level event, which in production would trigger alerts to Datadog or Sentry.
3. Crucially, **it does not crash the server**, and **it does not rollback the database transaction**. The Order is still safely `PREPARING` in the database, even if the user didn't get the WhatsApp ping.
