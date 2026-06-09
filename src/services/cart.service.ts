import { cache } from '../cache';
import { ProductRepository } from '../repositories/product.repository';
import { eventBus } from '../events';
import { v4 as uuidv4 } from 'uuid';
import { logger } from '../utils/logger';

export interface CartItem {
  productId: string;
  quantity: number;
  unitPrice: number;
}

export interface Cart {
  phoneNumber: string;
  items: CartItem[];
  totalAmount: number;
  createdAt: Date;
  updatedAt: Date;
  expiresAt: Date;
}

export class CartService {
  private productRepository: ProductRepository;
  private readonly TTL_SECONDS = 30 * 60; // 30 minutes

  constructor() {
    this.productRepository = new ProductRepository();
  }

  private getCartKey(phoneNumber: string): string {
    return `cart:${phoneNumber}`;
  }

  public async getCart(phoneNumber: string): Promise<Cart> {
    const data = await cache.get(this.getCartKey(phoneNumber));
    if (data) {
      try {
        const parsed = JSON.parse(data);
        const cartObj = {
          ...parsed,
          createdAt: new Date(parsed.createdAt),
          updatedAt: new Date(parsed.updatedAt),
          expiresAt: new Date(parsed.expiresAt),
        };
        logger.info('GET_CART', { cacheKey: this.getCartKey(phoneNumber), itemCount: cartObj.items.length });
        return cartObj;
      } catch {}
    }

    // Default empty cart
    const emptyCart = {
      phoneNumber,
      items: [],
      totalAmount: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
      expiresAt: new Date(Date.now() + this.TTL_SECONDS * 1000),
    };
    
    logger.info('GET_CART', { cacheKey: this.getCartKey(phoneNumber), itemCount: emptyCart.items.length });
    return emptyCart;
  }

  private calculateTotalAmount(items: CartItem[]): number {
    return items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  }

  private async saveCart(cart: Cart): Promise<void> {
    cart.updatedAt = new Date();
    cart.expiresAt = new Date(Date.now() + this.TTL_SECONDS * 1000);
    cart.totalAmount = this.calculateTotalAmount(cart.items);

    await cache.set(this.getCartKey(cart.phoneNumber), JSON.stringify(cart), this.TTL_SECONDS);
    logger.info('CART_SAVED', { cacheKey: this.getCartKey(cart.phoneNumber), itemCount: cart.items.length });

    await eventBus.publish({
      id: uuidv4(),
      eventName: 'CartUpdated',
      timestamp: new Date(),
      payload: {
        phoneNumber: cart.phoneNumber,
        totalAmount: cart.totalAmount,
        itemCount: cart.items.reduce((sum, item) => sum + item.quantity, 0),
      },
    });
  }

  public async addItem(phoneNumber: string, productId: string, quantity: number): Promise<void> {
    const cart = await this.getCart(phoneNumber);
    const product = await this.productRepository.findById(productId);
    if (!product) throw new Error('Product not found');

    logger.info('ADD_TO_CART', { phoneNumber, userId: 'unknown', productId, productName: product.name });

    const existingItem = cart.items.find((item) => item.productId === productId);

    if (existingItem) {
      existingItem.quantity += quantity;
      // Optionally update unitPrice to latest
      existingItem.unitPrice = product.price;
    } else {
      cart.items.push({ productId, quantity, unitPrice: product.price });
    }

    await this.saveCart(cart);
  }

  public async removeItem(phoneNumber: string, productId: string): Promise<void> {
    const cart = await this.getCart(phoneNumber);
    cart.items = cart.items.filter((item) => item.productId !== productId);
    await this.saveCart(cart);
  }

  public async clearCart(phoneNumber: string): Promise<void> {
    await cache.delete(this.getCartKey(phoneNumber));
    await eventBus.publish({
      id: uuidv4(),
      eventName: 'CartUpdated',
      timestamp: new Date(),
      payload: { phoneNumber, totalAmount: 0, itemCount: 0 },
    });
  }

  public async refreshExpiration(phoneNumber: string): Promise<void> {
    const cart = await this.getCart(phoneNumber);
    if (cart.items.length > 0) {
      await this.saveCart(cart);
    }
  }

  public async getExpirationTime(phoneNumber: string): Promise<Date | null> {
    const data = await cache.get(this.getCartKey(phoneNumber));
    if (!data) return null;
    try {
      const parsed = JSON.parse(data);
      return new Date(parsed.expiresAt);
    } catch {
      return null;
    }
  }

  // Backwards compatibility for existing code that expected calculateTotal to just return number
  public async calculateTotal(phoneNumber: string): Promise<number> {
    const cart = await this.getCart(phoneNumber);
    return cart.totalAmount;
  }
}
