import { ProductRepository } from '../repositories/product.repository';
import { OrderRepository } from '../repositories/order.repository';
import { CategoryRepository } from '../repositories/category.repository';
import { Product } from '@prisma/client';

export interface RecommendationResult {
  product: Product;
  score: number;
  reason: string;
}

export interface RecommendationResponse {
  topCategory: string | null;
  averageSpend: number;
  recommendations: RecommendationResult[];
}

export class RecommendationService {
  private productRepository = new ProductRepository();
  private orderRepository = new OrderRepository();
  private categoryRepository = new CategoryRepository();

  public async generateRecommendations(userId: string): Promise<RecommendationResponse | null> {
    const orders = await this.orderRepository.findUserOrdersWithItems(userId);
    
    if (orders.length === 0) {
      return null;
    }

    // 1. Calculate Average Spend
    const totalSpend = orders.reduce((sum, order) => sum + order.totalAmount, 0);
    const averageSpend = totalSpend / orders.length;

    // 2. Calculate Category Frequencies & Purchased Products
    const categoryFreq: Record<string, number> = {};
    const purchasedProductIds = new Set<string>();

    for (const order of orders) {
      for (const item of order.items) {
        purchasedProductIds.add(item.productId);
        if (item.product?.categoryId) {
          categoryFreq[item.product.categoryId] = (categoryFreq[item.product.categoryId] || 0) + item.quantity;
        }
      }
    }

    let topCategoryId: string | null = null;
    let maxFreq = 0;
    for (const [catId, freq] of Object.entries(categoryFreq)) {
      if (freq > maxFreq) {
        maxFreq = freq;
        topCategoryId = catId;
      }
    }

    let topCategoryName: string | null = null;
    if (topCategoryId) {
      const cat = await this.categoryRepository.findById(topCategoryId);
      if (cat) topCategoryName = cat.name;
    }

    // 3. Fetch Candidate Products via bounded queries
    const popularProducts = await this.productRepository.prisma.product.findMany({
      where: { isActive: true },
      orderBy: { orderItems: { _count: 'desc' } },
      take: 10,
      include: {
        _count: {
          select: { orderItems: true }
        }
      }
    });

    let maxOrderCount = 1;
    if (popularProducts.length > 0) {
      maxOrderCount = Math.max(1, popularProducts[0]._count.orderItems);
    }

    const crossSellProducts = topCategoryId ? await this.productRepository.prisma.product.findMany({
      where: { categoryId: topCategoryId, isActive: true },
      take: 10,
      include: {
        _count: { select: { orderItems: true } }
      }
    }) : [];

    const budgetProducts = await this.productRepository.prisma.product.findMany({
      where: {
        price: { gte: averageSpend * 0.7, lte: averageSpend * 1.3 },
        isActive: true
      },
      take: 10,
      include: {
        _count: { select: { orderItems: true } }
      }
    });

    // Merge candidates uniquely
    const candidateMap = new Map<string, any>();
    [...popularProducts, ...crossSellProducts, ...budgetProducts].forEach(p => {
      candidateMap.set(p.id, p);
    });

    const allProducts = Array.from(candidateMap.values());

    // 4. Score Products
    const scoredProducts: RecommendationResult[] = [];

    for (const p of allProducts) {
      let score = 0;
      let reason = '';
      const isPurchased = purchasedProductIds.has(p.id);
      
      // Calculate individual bucket scores
      const isFavCategory = topCategoryId && p.categoryId === topCategoryId;
      const crossSellScore = (isFavCategory && !isPurchased) ? 20 : 0;
      
      const isBudgetMatch = p.price >= averageSpend * 0.7 && p.price <= averageSpend * 1.3;
      const budgetScore = isBudgetMatch ? 10 : 0;
      
      const popularityScore = (p._count.orderItems / maxOrderCount) * 10;

      // Assign the highest reason bucket
      if (crossSellScore > budgetScore && crossSellScore > popularityScore) {
        score = crossSellScore;
        reason = topCategoryName ? `Because you love ${topCategoryName.toLowerCase()}` : 'Recommended for you';
      } else if (budgetScore > popularityScore) {
        score = budgetScore;
        reason = 'Matches your typical order value';
      } else {
        score = popularityScore;
        reason = popularityScore > 5 ? 'Trending this week' : 'Popular choice';
      }

      // If it was already purchased, drastically reduce its score so it doesn't crowd out new recommendations
      if (isPurchased) {
        score = -100;
      }

      if (score > 0) {
        scoredProducts.push({ product: p, score, reason });
      }
    }

    // Sort descending
    scoredProducts.sort((a, b) => b.score - a.score);

    // Pick top 3
    const top3 = scoredProducts.slice(0, 3);

    if (top3.length === 0) {
      return null;
    }

    console.log('RECOMMENDATION_GENERATED', {
      userId,
      topCategory: topCategoryName,
      averageSpend,
      recommendations: top3.map(r => ({ id: r.product.id, score: r.score, reason: r.reason }))
    });

    return {
      topCategory: topCategoryName,
      averageSpend,
      recommendations: top3
    };
  }
}
