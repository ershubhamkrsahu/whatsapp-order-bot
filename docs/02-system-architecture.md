# 02. System Architecture Deep Dive

## Overview
The platform is designed as an Event-Driven Monolith. By keeping it a monolith, we reduce network latency, simplify deployments, and maintain high developer velocity. By making it event-driven internally, we achieve the domain separation and non-blocking performance typically associated with microservices.

## Architectural Layers

### 1. Transport Layer (Ingress)
The Transport layer is strictly responsible for HTTP parsing, validation, and responding to the client as fast as possible. 
- **Technologies:** Express.js, Zod, Helmet.
- **Endpoints:**
  - `POST /api/webhook`: Receives payloads from Meta.
  - `GET /api/webhook`: Handles Meta's webhook verification challenge.
  - `POST /api/admin/*`: Secured via `x-api-key` for dashboard integration.
- **Rule:** Controllers must never contain business logic. They parse `req.body` using Zod, pass the clean data to a Service, and return a standardized JSON response.

### 2. Application Logic Layer (The Engine)
This layer contains the core flow control of the application.
- **Conversation Engine (`src/conversation/`)**: Implements a Finite State Machine (FSM). 
  - Why FSM? In chat, context is everything. If a user types "1", the engine needs to know if they are answering "Which category?" or "How many burgers?". State management prevents illogical flows.
- **Message Parser (`src/handlers/`)**: Normalizes different Meta message types (Text, Interactive Buttons, Interactive Lists) into a standard internal `BotMessage` format.

### 3. Business Services Layer
The brain of the application. Services enforce business rules.
- **Services:** `CartService`, `OrderService`, `RecommendationService`, `AIShoppingService`.
- **Rule:** Services can call other Services, but they should never execute SQL directly. They must rely on Repositories.
- **Reasoning:** If we need to change how a Recommendation is scored, we only touch `RecommendationService`. The routing and database queries remain unchanged.

### 4. Infrastructure & Data Layer (Repositories)
The Repository Pattern abstracts the Data Access Layer (DAL).
- **Technologies:** Prisma ORM, Neon PostgreSQL.
- **Repositories:** `UserRepository`, `ProductRepository`, `OrderRepository`.
- **Rule:** This is the only place where `prisma.*` is called.
- **Benefits:**
  - **Testing:** We can mock `ProductRepository` to return dummy data without standing up a test database.
  - **Refactoring:** If we switch from Prisma to DrizzleORM, we only rewrite the Repositories; the Business Services are completely unaffected.

### 5. Event-Driven Side-Effects (Event Bus)
To ensure high performance, slow operations (like sending an HTTP request to Meta's API) are moved off the main thread.
- **How it works:** When `OrderService.confirmOrder()` runs, it updates the DB inside a transaction. Once committed, it emits an `ORDER_CONFIRMED` event to the in-memory `EventEmitter`.
- **The Handler:** `NotificationHandler` listens for this event and executes the API call to Meta to notify the user.
- **Why this matters:** If Meta's API is experiencing a 5-second delay, our webhook endpoint still returns a `200 OK` to Meta in 50ms, preventing Meta from retrying the webhook.

## Specific Architecture Patterns Used

### Idempotency
Webhooks are 'at-least-once' delivery. We use an Idempotency Service to track processed message IDs.
- **Flow:** 
  1. Receive `messageId` = `wamid.12345`
  2. Check cache. If exists, drop payload and return 200.
  3. If not, store in cache with 24-hour TTL and process.

### Prisma Singleton Pattern
In serverless environments or hot-reloading dev environments, repeated `new PrismaClient()` calls exhaust database connection pools. We use a global singleton to ensure exactly one Prisma instance exists across the Node process.

### Strategy Pattern for Message Formatting
WhatsApp requires different JSON structures for Text, Buttons (max 3), and Lists (max 10). The `WhatsAppFormatter` utilizes a strategy approach to dynamically render the correct UI based on the number of options the Conversation Engine returns.

## Data Flow: Placing an Order

1. **User** clicks "Checkout" button in WhatsApp.
2. **Meta API** sends Webhook -> **Express WebhookController**.
3. **ConversationEngine** reads session, sees user is in `CART_REVIEW` state.
4. Engine calls **OrderService.createFromCart(userId)**.
5. **OrderService** pulls cart items, calculates totals.
6. **OrderService** calls **OrderRepository.createOrderWithItems()** (executes Prisma Transaction).
7. Transaction succeeds. **OrderService** emits `ORDER_CREATED` event.
8. **Express** returns `200 OK` to Meta.
9. *Background*: **NotificationHandler** catches `ORDER_CREATED` and sends "Your order is confirmed" back to the User via **WhatsAppIntegration**.

## Security Architecture
- **Webhook Verification:** We validate the SHA256 HMAC signature sent by Meta in the `X-Hub-Signature-256` header to ensure payloads actually come from Meta.
- **API Key Rotation:** The Admin API uses a simple `x-api-key`. For internal, server-to-server dashboard communication, this is faster and less complex than JWT, while remaining completely secure over HTTPS.
- **SQL Injection:** Prisma uses parameterized queries, neutralizing SQL injection vectors automatically.
