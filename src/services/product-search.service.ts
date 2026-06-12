import { database } from '../database/prisma';
import { Product } from '@prisma/client';

export class ProductSearchService {
  private prisma = database.client;

  public async searchProducts(query: string): Promise<Product[]> {
    if (!query || query.trim() === '') {
      return [];
    }

    const products = await this.prisma.product.findMany({
      where: {
        isActive: true,
        OR: [
          { name: { contains: query, mode: 'insensitive' } },
          { description: { contains: query, mode: 'insensitive' } },
          { category: { name: { contains: query, mode: 'insensitive' } } }
        ]
      },
      take: 10,
    });

    return products;
  }
}
