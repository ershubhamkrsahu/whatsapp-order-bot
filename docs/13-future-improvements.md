# 13. Future Improvements & Scaling Roadmap

## Overview
While the current architecture is production-ready for small to medium scale (thousands of daily active users), enterprise scale (millions of users) requires transitioning some internal components to distributed systems. This document outlines the roadmap for v2.0.

## Phase 1: Reliability Upgrades

### 1. Replace In-Memory Event Bus with BullMQ/Redis
- **Current Issue:** `EventEmitter` stores events in RAM. A server crash results in lost notifications.
- **Solution:** Implement BullMQ. When an order is created, push a job to a Redis queue. Worker processes pick up the jobs. If Meta's API is down, BullMQ handles exponential backoff retries automatically.

### 2. Implement Rate Limiting
- **Current Issue:** A malicious user could spam the webhook, consuming server resources.
- **Solution:** Add `express-rate-limit` backed by Redis. Restrict incoming messages to a reasonable limit (e.g., 60 messages per minute per Phone Number).

## Phase 2: Performance Enhancements

### 1. Catalog Caching
- **Current Issue:** Every time a user browses `Category 1`, a Prisma query is executed against Postgres.
- **Solution:** Cache the `getProductsByCategory` query in Redis. Set a cache invalidation hook on the `/api/admin/products` endpoint so the cache is only cleared when an admin updates inventory. This reduces DB read load by ~90%.

### 2. Edge Computing (Cloudflare Workers)
- **Current Issue:** Webhook payload signature verification consumes CPU cycles on our main Node.js server.
- **Solution:** Move the HMAC verification logic to a Cloudflare Worker at the edge. The worker verifies the signature and drops invalid traffic before it ever reaches our primary server infrastructure.

## Phase 3: Feature Expansion

### 1. Payment Integration (Stripe)
- **Current implementation:** Assumes Cash on Delivery (COD) or external payment.
- **Roadmap:** Integrate Stripe Payment Links.
  - Upon checkout, transition to `AWAITING_PAYMENT` state.
  - Generate a Stripe Checkout URL and send it to the user.
  - Setup a secondary webhook endpoint `/api/stripe/webhook`.
  - When Stripe sends `checkout.session.completed`, the system updates the Order status to `PAID` and emits the `ORDER_CONFIRMED` event.

### 2. RAG-based AI Assistant
- **Current implementation:** Rule-based keyword matching for product search.
- **Roadmap:** Implement a Retrieval-Augmented Generation (RAG) pipeline using OpenAI or Gemini.
  - Embed product descriptions into a Vector Database (like Pinecone or pgvector).
  - Allow users to ask complex questions: *"Do you have any gluten-free desserts under $10?"*
  - The LLM interprets the query, searches the vector DB, and returns the exact matching products to the `WhatsAppFormatter`.

### 3. Analytics Dashboard
- Build out the Next.js frontend to visualize data from the `OrderStatusHistory` table.
- Calculate average preparation times (Time between `PENDING` and `PREPARING` vs `SHIPPED`).
- Implement cohort analysis based on the `User` creation date.
