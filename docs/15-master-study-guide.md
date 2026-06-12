# 15. Master Study Guide (Interview Prep)

## 2-Minute Explanation
"I built an event-driven WhatsApp Food Ordering Bot. It uses Node.js and Express to receive webhook events from the Meta Graph API. The system routes user messages through a State Machine Conversation Engine, allowing them to browse a PostgreSQL database of products and add them to a Redis-backed shopping cart. When they check out, an Order is created, and an in-memory Event Bus triggers asynchronous WhatsApp push notifications to update the user on their food preparation status."

## 5-Minute Explanation
"At a high level, the architecture is split into three main areas: Transport, Business Logic, and Data. 
For Transport, I decoupled the Meta Webhook from the logic. A Message Handler parses incoming payloads and normalizes them, passing them to a Conversation Engine. The engine uses a finite state machine tracking if the user is `BROWSING` or at `CHECKOUT`.
For Data, I utilized a Repository Pattern on top of Prisma and PostgreSQL to ensure that if we swap databases later, our logic stays clean. Carts are isolated in Redis to prevent database bloat from abandoned sessions, and they auto-expire via TTL.
For Background Tasks, I implemented an Event Bus. When an order completes, the DB transaction finishes instantly, returning a 200 OK to the client. The Event Bus then asynchronously fires off handlers to trigger WhatsApp push messages, ensuring network latency from Meta never impacts our server's response times."

## 15-Minute Architecture Deep Dive
*Be prepared to draw this on a whiteboard.*
1. **Ingress**: Explain how Webhooks arrive and immediately hit an Idempotency middleware backed by Redis. Explain why: "Meta retries webhooks if we don't respond fast. Idempotency prevents users from being double-charged."
2. **State Machine**: Detail how the `SessionService` uses Redis to track state. "Without state, a bot doesn't know if '1' means 'Product ID 1' or 'Quantity 1'."
3. **Cart vs DB**: Defend the decision to split Cart into Redis and Orders into PostgreSQL. "Carts are volatile. Orders are permanent financial records."
4. **Event Bus**: Explain decoupling. "By utilizing an Event-Driven architecture, Admin API endpoints can transition order statuses in milliseconds, while the heavy lifting of calling external APIs happens in the background."

## 50+ Common Interview Questions

**Architecture & Design**
1. **Why Node.js for this project?** *(Async I/O handles thousands of concurrent webhook connections easily)*
2. **Explain the Repository Pattern.** *(Abstracts ORM queries away from Business Logic)*
3. **Why separate the Conversation Engine from the Message Handler?** *(Separation of Concerns: Parsing JSON vs State Management)*
4. **What happens if the Event Bus crashes?** *(In-memory events are lost; discuss durable queues like RabbitMQ or Kafka as a fix)*
5. **Why use a State Machine?** *(Prevents illogical flows, like trying to check out before starting a session)*
6. **Why a Monolith instead of Microservices?** *(Reduces network latency, simplifies local dev, and we achieve domain separation via the Event Bus.)*
7. **How does the Admin Dashboard communicate with the backend?** *(REST APIs secured by an x-api-key).*
8. **Explain the Singleton pattern usage.** *(Used in Database/Prisma client to prevent exhausting connection pools.)*
9. **Why decouple the WhatsApp sending logic?** *(So if Meta's API is slow, our backend doesn't block.)*
10. **How would you scale this to 1 million users?** *(Horizontal scaling of Node.js, read-replicas for Postgres, Redis cluster for carts.)*

**Databases**
11. **Why Prisma?** *(Type-safe schema generation and easy migrations.)*
12. **Why Neon PostgreSQL?** *(Serverless scaling and branching capabilities.)*
13. **How does Redis TTL work?** *(Keys self-delete after a timeframe, perfect for carts.)*
14. **What is a Prisma Transaction and where is it used?** *(Checkout: Ensures Order and OrderItems both succeed or both fail.)*
15. **How do you handle schema migrations in production?** *(prisma migrate deploy.)*
16. **Why do we need database indexes?** *(Speeds up queries. We indexed userId on Orders for fast history lookups.)*
17. **What happens to the cart when an order is placed?** *(Cart is flushed from Redis to prevent duplicate ordering.)*
18. **Why store metadata as a JSON string in PostgreSQL?** *(Allows flexible state storage without strict schema changes for every new feature.)*
19. **How do you prevent SQL injection?** *(Prisma uses parameterized queries under the hood.)*
20. **Why use UUIDs instead of auto-incrementing integers for IDs?** *(Prevents enumeration attacks and allows distributed ID generation.)*

**WhatsApp & Webhooks**
21. **What is a Webhook?** *(A reverse API; Meta calls us when a message arrives.)*
22. **How does the Idempotency layer work?** *(Hashes message ID in Redis. If the same ID arrives, we return 200 OK instantly without processing.)*
23. **What is the Webhook Verification process?** *(Meta sends a hub.challenge and hub.verify_token which we must echo back.)*
24. **Why do we need a 24-hour window for WhatsApp?** *(Meta policy: businesses can only reply to user-initiated messages within 24 hours.)*
25. **How do we handle rate limits from Meta?** *(Implement exponential backoff or use a message queue like BullMQ.)*
26. **What's the difference between interactive buttons and text messages?** *(Interactive buttons provide structured, predictable payloads instead of parsing free text.)*
27. **Why limit WhatsApp buttons to 3?** *(Meta's API limitation for quick-reply buttons. More than 3 requires a list message.)*
28. **How does the fallback logic work for unknown inputs?** *(It attempts AI intent parsing, and if that fails, returns a default menu prompt.)*
29. **What happens if Meta sends messages out of order?** *(Idempotency protects duplicates; timestamps can be used to drop stale messages.)*
30. **How do you test webhooks locally?** *(Using Ngrok to tunnel localhost to a public HTTPS URL.)*

**State Management & AI**
31. **What is the VIEWING_PRODUCTS state?** *(Locks the user into selecting a specific item so we don't misinterpret "1" as something else.)*
32. **How do we handle quantity selection?** *(After selecting an item, state moves to QUANTITY_SELECTION, awaiting a number.)*
33. **How does the AI Shopping Assistant rank products?** *(Using a custom scoring algorithm based on keywords, budget, and popularity.)*
34. **Why avoid LLMs for the AI Shopping feature?** *(Cost, latency, and hallucination risks. Rule-based NLP is faster and 100% predictable.)*
35. **How is Popularity calculated?** *(By counting the number of associated OrderItems in the database.)*
36. **What is the Recommendation Score logic?** *(Buckets products into Cross-sell, Budget Match, and Trending, applying a normalized 0-10 score.)*
37. **Why do we penalize previously purchased products in recommendations?** *(To encourage discovery; Reorder logic handles past purchases.)*
38. **What does the 'reorder' command do?** *(Instantly clears the cart, duplicates the last order, and jumps to CART_REVIEW.)*
39. **How do we handle synonyms in AI search?** *(A predefined dictionary maps words like "drink" or "coke" to the "Beverages" category.)*
40. **How do you prevent infinite loops in the conversation engine?** *(Explicit state transitions and falling back to IDLE if input is truly malformed.)*

**Security & DevSecOps**
41. **Why use an x-api-key for the Admin API?** *(Simple, stateless authentication without the overhead of JWTs for a private internal dashboard.)*
42. **What is Helmet.js?** *(Express middleware that secures HTTP headers against XSS and clickjacking.)*
43. **Why keep the `.env` file out of version control?** *(Prevents leaking database credentials and API keys.)*
44. **How do you handle unhandled promise rejections?** *(Global error handlers in Express and `process.on` listeners.)*
45. **Why validate `req.body` with Zod?** *(Prevents mass-assignment vulnerabilities and ensures type safety at runtime.)*
46. **What is CORS?** *(Cross-Origin Resource Sharing; we restrict which domains can call our Admin API.)*
47. **How do we prevent DDoS attacks on the webhook?** *(We rely on Meta's infrastructure and IP whitelisting, plus Redis rate limiting if needed.)*
48. **Why use Winston instead of console.log in production?** *(Provides structured JSON logging, log levels, and transports to external monitoring tools.)*
49. **How do we ensure zero-downtime deployments?** *(Running multiple Node instances behind a load balancer and running Prisma migrations carefully.)*
50. **What is the purpose of the `dev:full` script?** *(Uses concurrently to spin up the backend, frontend, and Ngrok tunnel simultaneously for better DX.)*

## Debugging Tips for Interviews
- **If Webhook fails:** Check Ngrok URL in Meta Dashboard.
- **If Cart is empty:** Ensure Redis connection string is valid.
- **If multiple orders generate:** Ensure Idempotency Service is not failing silently.
- **If Admin Dashboard fails to load orders:** Check `x-api-key` in headers.
