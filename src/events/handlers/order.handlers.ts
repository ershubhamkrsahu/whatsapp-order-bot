import { eventBus, OrderCreatedEvent, OrderStatusChangedEvent } from '../index';
import { logger } from '../../utils/logger';
import { metricsService } from '../../services/metrics.service';
import { WhatsappMessagingService } from '../../integrations/whatsapp/service';
import { OrderRepository } from '../../repositories/order.repository';
import { OrderStatus } from '../../conversation/states';

export const registerOrderHandlers = () => {
  const whatsappService = new WhatsappMessagingService();
  const orderRepo = new OrderRepository();

  eventBus.subscribe('OrderCreated', async (event) => {
    const payload = (event as OrderCreatedEvent).payload;
    logger.info(
      `Order created: ${payload.orderId} for User ${payload.userId} (Total: ₹${payload.totalAmount})`,
    );
    metricsService.increment('ordersCreated');
  });

  eventBus.subscribe('OrderStatusChanged', async (event) => {
    const payload = (event as OrderStatusChangedEvent).payload;
    logger.info(`ORDER_STATUS_CHANGED: ${payload.orderId} is now ${payload.status}`);

    try {
      const order = await orderRepo.findById(payload.orderId);
      if (!order || !order.user || !order.user.phoneNumber) {
        logger.error(`Could not send WhatsApp notification, order or user not found for ${payload.orderId}`);
        return;
      }

      const orderNum = order.orderNumber;
      let message = '';

      switch (payload.status) {
        case OrderStatus.CONFIRMED:
          message = `✅ Order Confirmed\n\nYour order #${orderNum} has been confirmed.`;
          break;
        case OrderStatus.PREPARING:
          message = `👨‍🍳 Preparing Your Food\n\nOur chefs have started preparing order #${orderNum}.`;
          break;
        case OrderStatus.SHIPPED:
          message = `🚚 Order On The Way\n\nOrder #${orderNum} has been shipped.`;
          break;
        case OrderStatus.DELIVERED:
          message = `🎉 Delivered\n\nEnjoy your meal!`;
          break;
        case OrderStatus.CANCELLED:
          message = `❌ Order Cancelled\n\nYour order #${orderNum} has been cancelled.`;
          break;
      }

      if (message) {
        await whatsappService.sendMessage(order.user.phoneNumber, message);
        logger.info(`WHATSAPP_NOTIFICATION_SENT for order ${payload.orderId} to ${order.user.phoneNumber}`);
      }
    } catch (error) {
      logger.error('Failed to process OrderStatusChanged event', error);
    }
  });
};
