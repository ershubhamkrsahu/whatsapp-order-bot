import { BaseRepository } from './base.repository';
import { Order, Prisma } from '@prisma/client';
import { OrderStatus } from '../conversation/states';

export interface IOrderRepository {
  createOrder(data: Prisma.OrderCreateInput): Promise<Order>;
  findById(id: string): Promise<Order | null>;
  findByNumber(orderNumber: number): Promise<Order | null>;
  findUserOrders(userId: string): Promise<Order[]>;
  updateStatus(id: string, oldStatus: string, newStatus: OrderStatus): Promise<Order>;
  findAll(): Promise<Order[]>;
}

export class OrderRepository extends BaseRepository<Order> implements IOrderRepository {
  public async findAll(): Promise<Order[]> {
    return this.prisma.order.findMany({
      orderBy: { createdAt: 'desc' },
      include: { user: true },
    });
  }

  public async createOrder(data: Prisma.OrderCreateInput): Promise<Order> {
    return this.prisma.order.create({ data });
  }

  public async findById(id: string): Promise<Order | null> {
    return this.prisma.order.findUnique({
      where: { id },
      include: { 
        items: { include: { product: true } }, 
        statusHistory: { orderBy: { createdAt: 'asc' } },
        user: true // Include user to easily get phoneNumber
      },
    });
  }

  public async findByNumber(orderNumber: number): Promise<Order | null> {
    return this.prisma.order.findUnique({
      where: { orderNumber },
      include: { 
        items: { include: { product: true } }, 
        statusHistory: { orderBy: { createdAt: 'asc' } },
        user: true 
      },
    });
  }

  public async findUserOrders(userId: string): Promise<Order[]> {
    return this.prisma.order.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  public async findUserOrdersWithItems(userId: string) {
    return this.prisma.order.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: { items: { include: { product: true } } },
    });
  }

  public async updateStatus(id: string, oldStatus: string, newStatus: OrderStatus): Promise<Order> {
    return this.prisma.$transaction(async (tx) => {
      const updatedOrder = await tx.order.update({
        where: { id },
        data: { status: newStatus },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: id,
          oldStatus,
          status: newStatus,
        },
      });

      return updatedOrder;
    });
  }
}
