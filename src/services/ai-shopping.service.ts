import { ProductRepository } from '../repositories/product.repository';
import { CategoryRepository } from '../repositories/category.repository';
import { BotResponse } from '../types/bot.types';
import { Product } from '@prisma/client';

const CATEGORY_SYNONYMS: Record<string, string[]> = {
  burger: ['burger', 'burgers'],
  drink: ['drink', 'drinks', 'beverage', 'cold drink', 'coke', 'pepsi'],
  dessert: ['dessert', 'sweet', 'cake', 'brownie', 'ice cream'],
  pizza: ['pizza', 'pizzas'],
};

const KEYWORDS = ['spicy', 'cold', 'sweet', 'veg', 'chicken', 'cheese', 'hot', 'crispy'];

export class AiShoppingService {
  private productRepository = new ProductRepository();
  private categoryRepository = new CategoryRepository();

  public async tryParseShoppingIntent(input: string): Promise<BotResponse | null> {
    const lowerInput = input.toLowerCase();

    const categoryMatch = this.detectCategory(lowerInput);
    const budgetMatch = this.extractBudget(lowerInput);
    const keywordsMatch = this.extractKeywords(lowerInput);
    const intentMatch = this.extractIntent(lowerInput); // 'cheapest', 'popular', 'best'

    let confidence = 0;
    if (categoryMatch) confidence += 1;
    if (budgetMatch !== null) confidence += 1;
    if (keywordsMatch.length > 0) confidence += 1;
    if (intentMatch) confidence += 1;

    if (confidence < 2) {
      return null;
    }

    console.log('AI_QUERY_DETECTED', { input, categoryMatch, budgetMatch, keywordsMatch, intentMatch, confidence });

    // Fetch and filter
    let products = await this.productRepository.findAllWithOrderCount();
    
    // Filter out unavailable products immediately
    products = products.filter(p => p.isActive);
    
    // Filter by budget
    if (budgetMatch !== null) {
      products = products.filter(p => p.price <= budgetMatch);
    }

    // Filter by category
    let matchedCategoryName = 'Any';
    if (categoryMatch) {
      const categories = await this.categoryRepository.findAll();
      // Match by finding the real category name in DB that includes the key
      const realCat = categories.find(c => c.name.toLowerCase().includes(categoryMatch));
      if (realCat) {
        products = products.filter(p => p.categoryId === realCat.id);
        matchedCategoryName = realCat.name;
      } else {
        matchedCategoryName = categoryMatch.charAt(0).toUpperCase() + categoryMatch.slice(1);
      }
    }

    // Explicit failure
    if (products.length === 0) {
      const catText = categoryMatch ? `\nCategory: ${matchedCategoryName}` : '';
      const budText = budgetMatch ? `\nBudget: ₹${budgetMatch}` : '';
      const keyText = keywordsMatch.length > 0 ? `\nKeywords: ${keywordsMatch.join(', ')}` : '';
      return {
        text: `🤖 AI Shopping Assistant\n\nNo products found matching:${catText}${budText}${keyText}\n\nTry increasing your budget or browsing the menu.`,
        buttons: [{ id: 'menu', title: 'Show Menu' }]
      };
    }

    // Rank products
    products = products.sort((a, b) => {
      // 1. Keyword match score
      const scoreA = this.scoreProductByKeywords(a, keywordsMatch);
      const scoreB = this.scoreProductByKeywords(b, keywordsMatch);
      if (scoreA !== scoreB) {
        return scoreB - scoreA;
      }

      // 2. Intent sorting
      if (intentMatch === 'cheapest') {
        return a.price - b.price;
      } else if (intentMatch === 'popular' || intentMatch === 'best') {
        // Rank by orderItems count (descending)
        return b._count.orderItems - a._count.orderItems;
      }

      return a.price - b.price; // default to cheapest if tied
    });

    const topRecommendations = products.slice(0, 3);
    console.log('AI_RECOMMENDATION_GENERATED', { count: topRecommendations.length });

    const catLine = categoryMatch ? `\nCategory: ${matchedCategoryName}` : '';
    const budLine = budgetMatch !== null ? `\nBudget: ₹${budgetMatch}` : '';
    const intentLine = intentMatch ? `\nLooking for: ${intentMatch.charAt(0).toUpperCase() + intentMatch.slice(1)}` : '';
    const recsList = topRecommendations.map(p => `🍔 ${p.name} - ₹${p.price}`).join('\n');

    return {
      text: `🤖 AI Shopping Assistant\n\nBased on your request:${catLine}${budLine}${intentLine}\n\nRecommended:\n\n${recsList}\n\nReply with the product name to add it to cart.`,
      buttons: [{ id: 'menu', title: 'Menu' }] // Provide menu fallback
    };
  }

  private detectCategory(input: string): string | null {
    for (const [key, synonyms] of Object.entries(CATEGORY_SYNONYMS)) {
      for (const syn of synonyms) {
        if (input.includes(syn)) {
          return key;
        }
      }
    }
    return null;
  }

  private extractBudget(input: string): number | null {
    const budgetRegex = /(under|below|less than|max)\s*₹?\s*(\d+)/i;
    const match = input.match(budgetRegex);
    if (match && match[2]) {
      return parseInt(match[2], 10);
    }
    return null;
  }

  private extractKeywords(input: string): string[] {
    const words = input.split(/\s+/);
    return KEYWORDS.filter(k => words.includes(k));
  }

  private extractIntent(input: string): string | null {
    if (input.includes('cheapest')) return 'cheapest';
    if (input.includes('popular')) return 'popular';
    if (input.includes('best')) return 'best';
    return null;
  }

  private scoreProductByKeywords(product: Product, keywords: string[]): number {
    if (keywords.length === 0) return 0;
    const text = `${product.name} ${product.description || ''}`.toLowerCase();
    let score = 0;
    for (const kw of keywords) {
      if (text.includes(kw)) score++;
    }
    return score;
  }
}
