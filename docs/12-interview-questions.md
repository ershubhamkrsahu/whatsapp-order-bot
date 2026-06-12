# 12. Interview Questions (Architecture & Design)

## Overview
This document contains high-level system design and behavioral questions aimed at evaluating a developer's understanding of why this specific architecture was chosen. (For quick-fire technical questions, see `15-master-study-guide.md`).

---

### 1. "Walk me through what happens when a user types 'Order a burger' in WhatsApp."
**Expected Answer Flow:**
1. Meta sends a POST request to `/api/webhook`.
2. Middleware validates the HMAC SHA-256 signature against our App Secret.
3. Idempotency middleware hashes the message ID in Redis. If new, we proceed.
4. Express returns `200 OK` to Meta immediately to prevent timeout retries.
5. The `MessageHandler` extracts the text and passes it to the `ConversationEngine`.
6. The Engine queries the PostgreSQL DB (via Prisma) for the user's `ConversationSession`.
7. Detecting the user is in the `IDLE` state, it routes the text to the `AIShoppingService`.
8. The NLP engine detects the keyword "burger", queries the DB for active products matching the term, and updates the session state to `VIEWING_PRODUCTS`.
9. The Engine calls the `WhatsAppFormatter` to create an Interactive List of burgers.
10. The payload is sent via an async HTTP POST to Meta's Cloud API.

### 2. "Why did you choose an Event-Driven architecture instead of standard sequential code?"
**Expected Answer Flow:**
1. **Performance:** External API calls (like sending WhatsApp messages) have unpredictable latency. Blocking the main thread or delaying the HTTP response to Meta can cause retry loops. Events decouple the fast DB write from the slow network request.
2. **Domain Isolation (SOLID):** The `OrderService` should only care about database integrity. It shouldn't import WhatsApp libraries. The Event Bus acts as a boundary, adhering to the Open/Closed Principle.

### 3. "How does the system handle race conditions if a user clicks a button multiple times quickly?"
**Expected Answer Flow:**
1. **Idempotency:** The first line of defense is the Redis Idempotency cache. If Meta forwards the exact same message ID twice, the second is instantly dropped.
2. **Atomic Operations:** If they are genuinely distinct messages arriving simultaneously (rare, but possible), operations like adding to the cart use Redis `HINCRBY`. Because Redis is single-threaded and processes commands sequentially, it guarantees atomic increments, preventing the classic read-modify-write race condition.

### 4. "You mentioned using a State Machine. Why not just use complex if/else statements?"
**Expected Answer Flow:**
State Machines enforce predictability. In chat, context is everything. Without a state machine, if a user types "2", the system has no idea what "2" refers to. By strictly declaring states (`AWAITING_QUANTITY`), we isolate validation logic. A state machine also prevents invalid transitions (e.g., trying to checkout an empty cart, or moving from `IDLE` straight to `PAYMENT`).

### 5. "What are the trade-offs of storing the Cart in Redis vs PostgreSQL?"
**Expected Answer Flow:**
- **Pros of Redis:** Lightning fast for read/write heavy operations. Auto-eviction via TTL means no cron jobs are needed to clean up abandoned carts. Prevents Postgres table bloat.
- **Cons of Redis:** Data is volatile. If the Redis cluster crashes and isn't persisting to disk (AOF/RDB), active carts are lost.
- **Conclusion:** Carts are transient. Losing a cart is an acceptable business risk compared to the performance degradation of writing every single cart modification to the primary relational database.

### 6. "How do you ensure historical price accuracy in your database?"
**Expected Answer Flow:**
If a user buys a burger for $5 today, and the admin raises the price to $6 tomorrow, the user's receipt must still say $5. We solve this at the schema level. The `Product` table holds the *current* price. When an order is created, the Prisma Transaction copies that exact price into the `price` column on the `OrderItem` table. Historical queries only look at `OrderItem.price`.

### 7. "If you had to scale this backend to handle 10,000 orders a minute, what changes would you make?"
**Expected Answer Flow:**
1. **Node.js Clustering:** Run multiple instances of the Node backend behind a load balancer (like AWS ALB or Nginx).
2. **Durable Queues:** Replace the in-memory Node `EventEmitter` with RabbitMQ or AWS SQS. If a Node instance crashes during high load, events won't be lost in RAM.
3. **Database Replicas:** Use Neon's read replicas to handle the read-heavy queries (like browsing categories) and direct only write traffic (Orders) to the primary Postgres instance.
4. **Caching:** Cache the entire product catalog in Redis, invalidating it only when an Admin updates a product, drastically reducing Postgres queries during the `BROWSING` state.
