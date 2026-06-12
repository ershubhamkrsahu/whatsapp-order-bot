# Order Lifecycle and Notifications Architecture

This document describes the flow of an order progressing through its lifecycle and how the system pushes updates to the customer via WhatsApp.

## Components Involved

1. **Admin / System Endpoints (`POST /admin/orders/:id/status`)**: Entry points for staff to update order statuses.
2. **`OrderStatusService`**: Centralizes the validation logic and persists both the `Order` status update and the `OrderStatusHistory` transition log.
3. **`EventBus`**: An in-memory or distributed message bus that decouples the persistence layer from the notification layer by emitting an `OrderStatusChanged` event.
4. **`Order Handlers`**: Listeners attached to the `EventBus` that react to status changes.
5. **`WhatsappMessagingService`**: Encapsulates the Meta API communication for outbound "push" notifications.

## The Data Flow

```mermaid
sequenceDiagram
    participant Admin as Admin Client
    participant API as Admin API (/admin)
    participant Service as OrderStatusService
    participant Repo as OrderRepository
    participant DB as PostgreSQL (Prisma)
    participant Bus as EventBus
    participant Handler as OrderStatusChangedHandler
    participant WhatsApp as WhatsappClient
    participant User as Customer (WhatsApp)

    Admin->>API: POST /admin/orders/123/status { "status": "SHIPPED" }
    API->>Service: updateOrderStatus("123", "SHIPPED")
    Service->>Repo: findById("123")
    Repo-->>Service: Order { status: "PREPARING" }
    
    %% Validation
    Note over Service: Validates: PREPARING -> SHIPPED is allowed.
    
    Service->>Repo: updateStatus("123", "PREPARING", "SHIPPED")
    Repo->>DB: TRANSACTION: Update Order + Insert OrderStatusHistory
    DB-->>Repo: Success
    Repo-->>Service: Updated Order
    
    %% Event Emission
    Service->>Bus: publish(OrderStatusChangedEvent)
    
    %% API Response returns immediately while event processes
    Service-->>API: Updated Order
    API-->>Admin: 200 OK
    
    %% Asynchronous Processing
    Bus->>Handler: trigger OrderStatusChanged
    Handler->>Repo: fetch user phone number
    Repo-->>Handler: phoneNumber
    Note over Handler: Maps SHIPPED to "🚚 Order Shipped" message
    Handler->>WhatsApp: sendTextMessage(phone, "🚚 Order Shipped...")
    WhatsApp->>User: Delivery Notification
```

## State Machine Diagram

The `OrderStatusService` internally enforces a strict linear state machine to ensure logical consistency.

```mermaid
stateDiagram-v2
    [*] --> PENDING
    
    PENDING --> CONFIRMED
    PENDING --> CANCELLED
    
    CONFIRMED --> PREPARING
    CONFIRMED --> CANCELLED
    
    PREPARING --> SHIPPED
    PREPARING --> CANCELLED
    
    SHIPPED --> DELIVERED
    
    DELIVERED --> [*]
    CANCELLED --> [*]
```

## Dev Endpoints

- `GET /dev/order-history/:id` provides a real-time sequential history of all transitions applied to an order.
- The `track <orderId>` command parses this sequence to render a timeline using appropriate emojis.
