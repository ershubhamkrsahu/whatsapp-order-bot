# 10. Security & Idempotency

## Overview
Building for WhatsApp means building for public internet exposure. The webhook endpoint is constantly bombarded by Meta's servers (and potentially malicious actors). Security and Idempotency are not afterthoughts; they are the primary gatekeepers of the application.

## 1. Idempotency (The Double-Charge Protector)

### The Problem
Meta expects a `200 OK` response to their webhooks within 2-3 seconds. If our server experiences high load, a database lock, or network latency, we might take 4 seconds to respond.
Meta assumes the webhook failed and **retries sending the exact same payload**.
If the payload is "Checkout cart", processing it twice means creating two orders and double-charging the customer.

### The Solution: Redis Idempotency Cache
We guarantee idempotency (a mathematical property meaning an operation can be applied multiple times without changing the result beyond the initial application) via Redis.

1. **Extract ID:** Every WhatsApp message has a globally unique `wamid` (e.g., `wamid.HBgL...`).
2. **SETNX Check:** Before parsing the payload, the Idempotency Middleware calls Redis:
   `SETNX idempotency:wamid.HBgL... "PROCESSED"`
3. **Atomic Evaluation:** `SETNX` (Set if Not Exists) is an atomic Redis command. 
   - If it returns `1`, this is the first time we've seen this message. We set a TTL of 24 hours and proceed.
   - If it returns `0`, we have seen this message before. We immediately drop the payload and return `200 OK` to Meta.

By placing this middleware *before* the Conversation Engine, we protect the entire database from duplicate transactions.

## 2. Webhook Signature Verification

### The Problem
Anyone with Postman can send a POST request to `our-domain.com/api/webhook` mimicking a Meta payload. If we don't verify the sender, an attacker could inject fraudulent orders.

### The Solution: X-Hub-Signature-256
Meta signs every webhook payload using our App Secret (configured in the Meta Dashboard). They place this signature in the `X-Hub-Signature-256` HTTP header.

**Verification Flow:**
1. Express middleware intercepts the raw body buffer (before JSON parsing).
2. We compute an HMAC SHA256 hash using the raw body and our `APP_SECRET`.
3. We use `crypto.timingSafeEqual` to compare our computed hash against the header provided by Meta.
   - *Why timingSafeEqual?* Standard string comparison (`===`) stops at the first differing character. Attackers can measure the microsecond difference in response times to guess the signature byte-by-byte (a Timing Attack). `timingSafeEqual` always takes the exact same amount of time to execute, regardless of where the mismatch occurs.
4. If they do not match, we throw a `403 Forbidden` and drop the request.

## 3. Input Validation (Zod)

### The Problem
Even if the payload genuinely comes from Meta, or a legitimate Admin, relying on JavaScript's dynamic typing (`req.body.status`) can lead to runtime crashes or NoSQL injection vectors.

### The Solution: Schema Validation
We use **Zod** to declare strict schemas for all ingress points.
- **Admin Endpoints:** If an admin tries to update a status to `SUPER_PREPARING` (an invalid enum), the Zod middleware intercepts it, returns a `400 Bad Request` with exact field errors, and prevents the logic layer from executing.
- **Type Inference:** Zod schemas are automatically converted into TypeScript interfaces, ensuring the developer experience matches the runtime reality.

## 4. Admin API Security (x-api-key)

### The Problem
The Admin endpoints (`/api/admin/*`) are used by a Next.js frontend to manage the store. They must be secured.

### The Solution: Stateless API Keys
While JWTs are popular for User-to-Server communication, our Admin dashboard is Server-to-Server (Next.js server actions calling Node.js). 
We use a simple `x-api-key` header.
- **Why?** It's stateless, requires zero database lookups, and has zero overhead.
- **Implementation:** An Express middleware checks if `req.header('x-api-key') === process.env.ADMIN_API_KEY`. If not, `401 Unauthorized`.
- **Security:** As long as the traffic is encrypted via HTTPS (TLS), the header cannot be intercepted, making it highly secure for internal microservice communication.

## 5. Security Headers (Helmet)

The Express app utilizes `helmet()`. This middleware automatically injects critical HTTP response headers:
- `Strict-Transport-Security` (HSTS): Forces browsers to use HTTPS.
- `X-Content-Type-Options: nosniff`: Prevents MIME-sniffing attacks.
- `X-Frame-Options: DENY`: Prevents Clickjacking by disallowing the API from being embedded in an iframe.
