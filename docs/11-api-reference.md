# 11. API Reference

## Overview
This document outlines the exposed HTTP interfaces. The system exposes two distinct APIs:
1. **Public Webhook API**: Used exclusively by Meta.
2. **Private Admin API**: Used exclusively by the frontend Dashboard (e.g., Next.js).

---

## 1. Public Webhook API

### Meta Webhook Verification
**Endpoint:** `GET /api/webhook`
**Purpose:** Meta uses this endpoint once during App setup to verify we own the URL.

**Query Parameters:**
- `hub.mode`: String (Expected: `subscribe`)
- `hub.challenge`: Integer (Meta's random challenge number)
- `hub.verify_token`: String (Must match our `VERIFY_TOKEN` env variable)

**Response:**
- `200 OK`: Returns the raw integer from `hub.challenge`.
- `403 Forbidden`: If the verify_token is incorrect.

### Meta Message Ingress
**Endpoint:** `POST /api/webhook`
**Purpose:** Receives all inbound messages, delivery receipts, and read receipts from WhatsApp users.

**Headers:**
- `X-Hub-Signature-256`: SHA256 HMAC signature of the payload.

**Request Body (Truncated Example):**
```json
{
  "object": "whatsapp_business_account",
  "entry": [{
    "id": "WHATSAPP_BUSINESS_ACCOUNT_ID",
    "changes": [{
      "value": {
        "messages": [{
          "from": "15551234567",
          "id": "wamid.HBgL...",
          "type": "text",
          "text": { "body": "Hello" }
        }]
      }
    }]
  }]
}
```

**Response:**
- `200 OK`: Always returned immediately if the signature matches, regardless of internal processing success, to prevent Meta retry loops.

---

## 2. Private Admin API

All Admin API endpoints require the `x-api-key` header to match the `ADMIN_API_KEY` environment variable.

### Get All Orders
**Endpoint:** `GET /api/admin/orders`
**Purpose:** Fetches a paginated list of orders, typically sorted by `createdAt` descending.

**Query Parameters:**
- `page`: Integer (Default: 1)
- `limit`: Integer (Default: 50)
- `status`: String (Optional filter, e.g., `PENDING`)

**Response (`200 OK`):**
```json
{
  "data": [
    {
      "id": "uuid",
      "orderNumber": "ORD-29A8",
      "status": "PENDING",
      "totalAmount": 14.50,
      "createdAt": "2023-10-27T10:00:00Z"
    }
  ],
  "meta": { "total": 120, "page": 1 }
}
```

### Update Order Status
**Endpoint:** `PATCH /api/admin/orders/:id/status`
**Purpose:** Transitions an order's status (e.g., from `PENDING` to `PREPARING`). This action triggers the Event Bus to notify the user via WhatsApp.

**Path Parameters:**
- `id`: UUID of the order.

**Request Body:**
```json
{
  "status": "PREPARING" // Must be a valid OrderStatus enum
}
```

**Response (`200 OK`):**
```json
{
  "success": true,
  "order": {
    "id": "uuid",
    "status": "PREPARING"
  }
}
```

### Manage Product Availability
**Endpoint:** `PATCH /api/admin/products/:id`
**Purpose:** Soft-deletes or marks a product as out of stock without deleting historical order data.

**Path Parameters:**
- `id`: UUID of the product.

**Request Body:**
```json
{
  "isActive": false
}
```

**Response (`200 OK`):**
```json
{
  "success": true,
  "product": {
    "id": "uuid",
    "isActive": false
  }
}
```

## Error Formats
All errors are normalized through standard Express Error middleware.

**Structure:**
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid status enum provided.",
    "details": ["Status must be one of: PENDING, CONFIRMED..."]
  }
}
```
