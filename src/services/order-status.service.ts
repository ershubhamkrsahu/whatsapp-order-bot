import { OrderRepository } from '../repositories/order.repository';
import { OrderStatus } from '../conversation/states';
import { eventBus } from '../events';
import { v4 as uuidv4 } from 'uuid';

export class OrderStatusService {
  private orderRepository: OrderRepository;

  constructor() {
    this.orderRepository = new OrderRepository();
  }

  // Define valid state transitions
  private validTransitions: Record<string, string[]> = {
    [OrderStatus.PENDING]: [OrderStatus.CONFIRMED, OrderStatus.PREPARING, OrderStatus.SHIPPED, OrderStatus.DELIVERED, OrderStatus.CANCELLED],
    [OrderStatus.CONFIRMED]: [OrderStatus.PREPARING, OrderStatus.SHIPPED, OrderStatus.DELIVERED, OrderStatus.CANCELLED],
    [OrderStatus.PREPARING]: [OrderStatus.SHIPPED, OrderStatus.DELIVERED, OrderStatus.CANCELLED],
    [OrderStatus.SHIPPED]: [OrderStatus.DELIVERED, OrderStatus.CANCELLED],
    [OrderStatus.DELIVERED]: [],
    [OrderStatus.CANCELLED]: [],
    [OrderStatus.PACKING]: [OrderStatus.SHIPPED, OrderStatus.DELIVERED, OrderStatus.CANCELLED],
  };

  public async updateOrderStatus(orderId: string, newStatus: string): Promise<any> {
    const order = await this.orderRepository.findById(orderId);
    if (!order) {
      throw new Error(`Order ${orderId} not found`);
    }

    const currentStatus = order.status;

    if (currentStatus === newStatus) {
      return order; // No change needed
    }

    const allowedNextStates = this.validTransitions[currentStatus] || [];
    if (!allowedNextStates.includes(newStatus)) {
      throw new Error(`Invalid status transition from ${currentStatus} to ${newStatus}`);
    }

    const targetStatus = newStatus as OrderStatus;

    // Persist update in DB (which also logs to OrderStatusHistory)
    const updatedOrder = await this.orderRepository.updateStatus(orderId, currentStatus, targetStatus);

    // Emit event for handlers (e.g., WhatsApp Push Notification)
    await eventBus.publish({
      id: uuidv4(),
      eventName: 'OrderStatusChanged',
      timestamp: new Date(),
      payload: {
        orderId,
        status: targetStatus,
      },
    });

    return updatedOrder;
  }
}
