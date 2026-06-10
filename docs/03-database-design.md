# 03. Database Design & Prisma Schema

## Overview
The application uses **Neon PostgreSQL** managed via **Prisma ORM**. The database is fully normalized to 3NF where appropriate, ensuring data integrity for financial transactions (Orders), while allowing flexibility for transient state data (Conversation Sessions).

## Core Entities & Relationships

### 1. User
The core identity of the customer.
- **Fields:** `id` (UUID, PK), `phoneNumber` (String, Unique), `name` (String?), `createdAt`, `updatedAt`.
- **Reasoning:** `phoneNumber` is unique and indexed because it acts as the primary lookup key when a webhook arrives from Meta. We use UUIDs instead of auto-incrementing integers to prevent ID enumeration attacks (e.g., guessing how many users the platform has).

### 2. ConversationSession
Tracks the current state of the user in the State Machine.
- **Fields:** `id`, `userId` (UUID, FK, Unique), `state` (String), `context` (JSON), `lastActivity` (DateTime).
- **Relationship:** 1-to-1 with User.
- **Reasoning:** `state` tracks the FSM (e.g., `BROWSING`, `CHECKOUT`). `context` is a JSONB column. Why JSON? Because the data needed changes drastically between states (e.g., storing a search query vs storing pagination offsets). A JSON column allows maximum flexibility without constant schema migrations. `lastActivity` is indexed to easily run cron jobs that reset sessions that have been idle for > 2 hours.

### 3. Category & Product
The Catalog system.
- **Category:** `id`, `name` (Unique), `description`.
- **Product:** `id`, `categoryId` (FK), `name`, `price` (Float), `isActive` (Boolean).
- **Reasoning:** `isActive` allows administrators to soft-delete or hide out-of-stock products without deleting them. Deleting a product would violate foreign key constraints on historical Orders. Unavailable products are filtered out at the Repository layer for customer queries but remain visible to Admin queries.

### 4. Order & OrderItem
The financial and transactional records.
- **Order:** `id`, `orderNumber` (String, Unique), `userId` (FK), `status` (Enum), `totalAmount` (Float), `createdAt`.
- **OrderItem:** `id`, `orderId` (FK), `productId` (FK), `quantity` (Int), `price` (Float).
- **Reasoning:** `price` is duplicated on `OrderItem` intentionally. If a product's price changes next year, historical orders must retain the price the user *actually paid* at the time of purchase. `orderNumber` is generated as a human-readable short code (e.g., `ORD-2938`) for customer support, decoupled from the underlying UUID.

### 5. OrderStatusHistory
An append-only audit log for tracking the lifecycle of an order.
- **Fields:** `id`, `orderId` (FK), `status` (Enum), `changedAt` (DateTime).
- **Reasoning:** Provides total observability into how long an order sat in `PENDING` before moving to `PREPARING`. Critical for Admin Dashboard analytics to measure kitchen performance.

## Prisma Specifics

### Enums
We use database-level Enums for `OrderStatus`:
```prisma
enum OrderStatus {
  PENDING
  CONFIRMED
  PREPARING
  SHIPPED
  DELIVERED
  CANCELLED
}
```
This ensures data integrity at the database engine level, preventing bad data from ever being written.

### Transactions
Prisma Transactions (`prisma.$transaction`) are heavily utilized during Checkout.
When converting a Cart to an Order, we must:
1. Create the `Order` record.
2. Create multiple `OrderItem` records.
3. Update the `ConversationSession` state.
4. Create the initial `OrderStatusHistory` entry.

If any of these fail (e.g., network drop, validation error), the entire transaction rolls back. This guarantees we never end up with an Order that has no Items, or a user charged for an order that wasn't recorded.

### Indexing Strategy
To ensure query performance remains sub-10ms even with millions of rows, explicit indexes are defined:
- `@@index([phoneNumber])` on User.
- `@@index([userId])` on Order (For quickly pulling order history).
- `@@index([categoryId, isActive])` on Product (For fast catalog browsing).
- `@@index([lastActivity])` on ConversationSession (For TTL sweeps).

## Database Provider: Neon Serverless Postgres
We utilize Neon because of its serverless architecture:
- **Connection Pooling:** Built-in connection pooling handles the bursty nature of Webhook traffic without connection exhaustion.
- **Branching:** Allows us to instantly clone the production database schema and data into a "Preview Branch" for running E2E tests in CI/CD without impacting production.
