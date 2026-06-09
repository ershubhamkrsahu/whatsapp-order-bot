import { OrderRepository } from '../repositories/order.repository';
import { CartService } from './cart.service';
import { OrderStatus } from '../conversation/states';
import { eventBus } from '../events';
import { v4 as uuidv4 } from 'uuid';

export class OrderService {
  private orderRepository: OrderRepository;
  private cartService: CartService;

  constructor() {
    this.orderRepository = new OrderRepository();
    this.cartService = new CartService();
  }

  public async createOrderFromCart(userId: string, phoneNumber: string) {
    const cart = await this.cartService.getCart(phoneNumber);
    if (cart.items.length === 0) {
      throw new Error('Cart is empty');
    }

    // Verify all products are still active
    const productRepository = new (require('../repositories/product.repository').ProductRepository)();
    const unavailableItems: string[] = [];
    for (const item of cart.items) {
      const product = await productRepository.findById(item.productId);
      if (!product || !product.isActive) {
        unavailableItems.push(product?.name || 'Unknown Product');
      }
    }

    if (unavailableItems.length > 0) {
      throw new Error(`The following items are no longer available: ${unavailableItems.join(', ')}`);
    }

    const totalAmount = await this.cartService.calculateTotal(phoneNumber);

    const order = await this.orderRepository.createOrder({
      user: { connect: { id: userId } },
      totalAmount,
      status: OrderStatus.PENDING,
      items: {
        create: cart.items.map((item) => ({
          product: { connect: { id: item.productId } },
          quantity: item.quantity,
          unitPrice: item.unitPrice,
        })),
      },
    });

    await eventBus.publish({
      id: uuidv4(),
      eventName: 'OrderCreated',
      timestamp: new Date(),
      payload: {
        orderId: order.id,
        userId,
        totalAmount,
      },
    });

    return order;
  }

  public async getRecentOrders(userId: string) {
    return this.orderRepository.findUserOrders(userId);
  }

  public async getOrderById(orderId: string) {
    return this.orderRepository.findById(orderId);
  }

  public async getOrderByNumber(orderNumber: number) {
    return this.orderRepository.findByNumber(orderNumber);
  }

  public async getAllOrders() {
    // Requires findAll() to be implemented in OrderRepository
    return this.orderRepository.findAll();
  }
}
