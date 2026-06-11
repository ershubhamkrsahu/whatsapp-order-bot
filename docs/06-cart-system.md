# 06. Cart System & Redis Integration

## Overview
The Shopping Cart is a highly volatile, read/write-heavy component. Users frequently add, remove, or abandon items. Storing cart data in the primary PostgreSQL database leads to rapid table bloat and unnecessary write I/O. Therefore, the Cart System is implemented entirely in memory using **Redis**.

## Architecture & Data Structures

### Redis Keys & Hashes
We use Redis Hashes (`HSET`, `HGETALL`) to store cart data efficiently.
- **Key Structure:** `cart:{userId}`
- **Field:** `productId`
- **Value:** `quantity` (Stringified JSON or integer)

**Example Redis Layout:**
```text
cart:550e8400-e29b-41d4-a716-446655440000
  ├─ product_uuid_1: 2
  ├─ product_uuid_2: 1
```

### Why Redis?
1. **Performance:** Sub-millisecond read/write speeds, crucial when updating the cart synchronously within the FSM flow.
2. **Auto-Expiration (TTL):** We apply a `EXPIRE` command (e.g., 2 hours) every time the cart is touched. Abandoned carts automatically evaporate, requiring zero cleanup logic or cron jobs in Node.js.
3. **Data Types:** Redis Hashes allow us to increment the quantity of a specific product (`HINCRBY`) atomically without fetching the whole cart, modifying it, and saving it back (which would risk race conditions).

## Cart Lifecycle

### 1. Adding an Item
Triggered when the Conversation Engine transitions out of `AWAITING_QUANTITY`.
- **Validation:** `ProductRepository` is queried to ensure the product exists, is `isActive = true`, and (if implemented) is in stock.
- **Insertion:** `CartService.addItem(userId, productId, quantity)` executes a Redis pipeline:
  ```javascript
  redis.multi()
    .hincrby(`cart:${userId}`, productId, quantity)
    .expire(`cart:${userId}`, 7200) // Reset 2hr TTL
    .exec();
  ```

### 2. Viewing the Cart
Triggered during `CART_REVIEW`.
- **Hydration:** Redis only stores `productId` and `quantity`. It does not store Prices or Names. 
- `CartService` fetches the Hash from Redis, extracts all Product IDs, and performs a single `IN` query via Prisma against the PostgreSQL DB to fetch current prices and names.
- **Reasoning:** Price Integrity. If a user adds an item to their cart, and the admin changes the price 10 minutes later, the user will see the *current, updated* price when reviewing their cart.

### 3. Clearing the Cart
- Executed via `DEL cart:{userId}`.
- Triggered automatically when an Order is successfully created, or manually via the `cancel` global command.

## Edge Cases Handled

### Product Unavailability
What happens if a user adds "Cheese Burger" to their cart, but before they checkout, the Admin marks "Cheese Burger" as `isActive = false`?
- **The Hydration Check:** When `CartService.getCartHydrated()` runs during Checkout, it queries the DB. If "Cheese Burger" is not returned (because it's inactive), the Service detects a mismatch between Redis keys and DB results.
- **Resolution:** The Service throws an `InventoryError`. The Conversation Engine catches this, removes the invalid item from Redis, and notifies the user: "Some items in your cart are no longer available and have been removed."

### Race Conditions
Because node is single-threaded, race conditions within the same instance are rare, but across a clustered deployment, two rapid webhooks could theoretically attempt to mutate the cart simultaneously.
- **Solution:** Redis atomic operations (`HINCRBY`) ensure that if two "add 1 burger" commands arrive at the exact same millisecond, the final value will correctly be 2, rather than one overwriting the other.

## Smart Reorder Integration
The Cart Service provides a `cloneOrderToCart(userId, previousOrderId)` method.
- It pulls the `OrderItems` from a historical order via Prisma.
- It verifies all items are still active.
- It rapidly populates the Redis Hash using `HMSET`.
- This powers the "Reorder Last Meal" feature, turning a multi-step process into a 1-click action.
