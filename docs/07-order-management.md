# 07. Order Management & Checkout

## Overview
The Order system handles the transition from a volatile Redis Cart to a permanent PostgreSQL financial record. It demands absolute data integrity, historical price immutability, and atomic state transitions.

## The Checkout Process

When the user is in `CART_REVIEW` and clicks the `checkout` button, the Conversation Engine invokes `OrderService.createFromCart(userId)`.

### 1. Pre-Flight Validation
Before touching the database, we ensure the checkout is valid:
1. **Cart Existence:** Verify the user actually has items in Redis.
2. **Inventory/Availability Validation:** Hydrate the cart with the DB. If a product was marked inactive *while* it was in the user's cart, throw an error, remove it from the cart, and force the user to review their cart again.
3. **Total Calculation:** Recalculate the cart total based on current database prices, *not* what might have been cached in the cart.

### 2. The Atomic Transaction
Data integrity requires that creating an Order, creating its OrderItems, writing the initial History log, and deleting the Cart must all happen successfully, or not at all.

This is executed using a **Prisma Interactive Transaction**:
```typescript
const order = await prisma.$transaction(async (tx) => {
  // 1. Create the base Order record
  const newOrder = await tx.order.create({
    data: {
      userId,
      status: OrderStatus.PENDING,
      totalAmount: calculatedTotal,
      orderNumber: generateShortOrderCode(),
    }
  });

  // 2. Create OrderItems (mapping DB prices to the items)
  await tx.orderItem.createMany({
    data: cartItems.map(item => ({
      orderId: newOrder.id,
      productId: item.id,
      quantity: item.quantity,
      price: item.currentDbPrice // Locks the price historically
    }))
  });

  // 3. Create Audit Log
  await tx.orderStatusHistory.create({
    data: {
      orderId: newOrder.id,
      status: OrderStatus.PENDING
    }
  });

  return newOrder;
});
```

### 3. Post-Transaction Actions
Once `prisma.$transaction` commits successfully:
1. **Clear Cart:** `redis.del(cartKey)` is executed. If this fails, it's not a critical data loss (TTL will handle it), but we attempt it immediately.
2. **Clear Session State:** The `ConversationSession` context is wiped and the state returns to `IDLE`.
3. **Emit Event:** `EventBus.emit('ORDER_CREATED', { orderId, userId })`.

## Historical Price Immutability

Notice in Step 2 of the transaction, we write `item.currentDbPrice` into the `OrderItem` table.
- **Why?** The `Product` table has a `price` column. If an Admin raises the price of a Burger from $5 to $6 tomorrow, previous orders must still total $5. 
- By copying the price at the moment of checkout into the `OrderItem` row, we completely decouple historical financial records from live catalog pricing.

## Order Number Generation

While the database uses UUIDs (`id`), customers cannot be expected to reference UUIDs (e.g., `550e8400-e29b-41d4...`) when speaking to support or checking order status.
- We generate an `orderNumber` column.
- **Format:** Typically a short alphanumeric string, e.g., `ORD-29A8`.
- This is indexed and enforced as `UNIQUE` at the database level.

## State Machine Constraints vs Order Lifecycle

It is crucial to differentiate the `ConversationSession.state` from the `Order.status`.
- **Session State:** Belongs to the FSM (e.g., `CART_REVIEW`).
- **Order Status:** Belongs to the kitchen/logistics (e.g., `PENDING`, `PREPARING`, `DELIVERED`).

Once checkout completes, the Session State is `IDLE`. The user is free to browse the menu and start a *new* order, completely independent of the fact that their previous order is currently `PREPARING` in the kitchen.

## Admin Capabilities

The `/api/admin/orders` endpoints allow dashboard administrators to interact with these records.
- **Order Status Transition:** An admin can move an order from `PENDING` to `PREPARING`.
- This API call:
  1. Updates the `Order.status` column.
  2. Inserts a new row into `OrderStatusHistory` for auditing.
  3. Emits `ORDER_STATUS_CHANGED` to the Event Bus, which triggers a WhatsApp message to the customer ("Your food is being prepared!").
