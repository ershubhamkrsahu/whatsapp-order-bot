import { BotResponse } from '../types/bot.types';
import { SessionService } from '../services/session.service';
import { ProductBrowsingService } from '../services/product-browsing.service';
import { CartService } from '../services/cart.service';
import { OrderService } from '../services/order.service';
import { ConversationSession } from '@prisma/client';
import { ConversationState, OrderStatus } from './states';
import { eventBus } from '../events';
import { v4 as uuidv4 } from 'uuid';
import { AiShoppingService } from '../services/ai-shopping.service';
import { RecommendationService } from '../services/recommendation.service';
import { ProductSearchService } from '../services/product-search.service';

export class ConversationEngine {
  private sessionService = new SessionService();
  private browsingService = new ProductBrowsingService();
  private cartService = new CartService();
  private orderService = new OrderService();
  private aiShoppingService = new AiShoppingService();
  private recommendationService = new RecommendationService();
  private productSearchService = new ProductSearchService();

  public async process(
    phoneNumber: string,
    userId: string,
    message: string,
    session: ConversationSession,
  ): Promise<BotResponse> {
    const input = message.trim().toLowerCase();

    // 1. Global Commands
    if (['start', 'home'].includes(input)) {
      return this.handleShowMenu(userId, false);
    }
    if (['menu', 'help', 'browse_categories'].includes(input)) {
      return this.handleShowMenu(userId, true);
    }
    if (input === 'cart') {
      return this.handleShowCart(phoneNumber, userId);
    }
    if (input === 'checkout') {
      return this.handleCheckout(phoneNumber, userId);
    }
    if (input === 'orders') {
      return this.handleShowOrders(userId);
    }
    if (input === 'latest order') {
      return this.handleLatestOrder(userId);
    }
    if (input.startsWith('track ')) {
      return this.handleTrackOrder(input.replace('track ', '').trim());
    }
    if (input.startsWith('search ')) {
      return this.handleProductSearch(input.replace('search ', '').trim(), userId);
    }
    if (input.match(/^order #\d+$/)) {
      return this.handleTrackOrder(input.replace('order #', '').trim());
    }
    if (input === 'reorder' || input === 'reorder_preview') {
      return this.handleReorderPreview(userId);
    }
    if (input === 'confirm_reorder') {
      return this.handleReorderConfirm(phoneNumber, userId);
    }

    // 2. State-Based Routing
    switch (session.currentState as ConversationState) {
      case ConversationState.IDLE:
        // Attempt AI Shopping Parsing as last resort before unknown command fallback
        const aiResponseIdle = await this.aiShoppingService.tryParseShoppingIntent(input);
        if (aiResponseIdle) {
          await this.sessionService.updateState(userId, ConversationState.AI_RECOMMENDATION);
          return aiResponseIdle;
        }
        return this.handleShowMenu(userId);

      case ConversationState.BROWSING:
        return this.handleCategorySelection(input, userId);

      case ConversationState.VIEWING_PRODUCTS:
      case ConversationState.AI_RECOMMENDATION:
        return this.handleProductSelection(input, phoneNumber, userId);

      case ConversationState.CART_REVIEW:
        if (input === 'clear') {
          await this.cartService.clearCart(phoneNumber);
          return {
            text: 'Your cart has been cleared.',
            buttons: [{ id: 'menu', title: 'Back to Menu' }],
          };
        }
        return this.handleShowCart(phoneNumber, userId);

      case ConversationState.CHECKOUT:
        if (input === 'confirm') {
          return this.handleCheckoutConfirm(phoneNumber, userId);
        }
        // If not 'confirm', show checkout summary again
        return this.handleCheckout(phoneNumber, userId);

      default:
        // Attempt AI Shopping Parsing as last resort before unknown command fallback
        const aiResponseDefault = await this.aiShoppingService.tryParseShoppingIntent(input);
        if (aiResponseDefault) {
          await this.sessionService.updateState(userId, ConversationState.AI_RECOMMENDATION);
          return aiResponseDefault;
        }

        return {
          text: 'I am not sure how to help with that. Type "menu" to see options.',
          buttons: [{ id: 'menu', title: 'Show Menu' }],
        };
    }
  }

  private async handleShowMenu(userId: string, skipRecommendations: boolean = false): Promise<BotResponse> {
    await this.sessionService.updateState(userId, ConversationState.BROWSING);
    
    if (!skipRecommendations) {
      const recommendationsResult = await this.recommendationService.generateRecommendations(userId);
      if (recommendationsResult) {
        const { recommendations } = recommendationsResult;
        const recList = recommendations.map(r => `🔥 ${r.product.name}\n${r.reason}`).join('\n\n');
        const text = `👋 Welcome Back!\n\nRecommended For You\n\n${recList}\n\nWhat would you like to do?`;
        return {
          text,
          buttons: [
            { id: 'reorder_preview', title: 'Order Again' },
            { id: 'browse_categories', title: 'Browse Menu' }
          ]
        };
      }
    }

    const categories = await this.browsingService.listCategories();
    return {
      text: '🍽️ Welcome to FoodExpress\n\nOrder your favorite food in seconds.\n\nChoose a category below:',
      buttons: categories.map((c) => ({ id: c.id, title: c.name })),
    };
  }

  private async handleCategorySelection(input: string, userId: string): Promise<BotResponse> {
    const categories = await this.browsingService.listCategories();
    // Match by exact name, ID, or partial name
    const category = categories.find((c) => 
      c.id === input || 
      c.name.toLowerCase() === input ||
      c.name.toLowerCase().includes(input)
    );

    if (!category) {
      // Attempt AI Shopping Parsing as last resort before unknown command fallback
      const aiResponse = await this.aiShoppingService.tryParseShoppingIntent(input);
      if (aiResponse) {
        await this.sessionService.updateState(userId, ConversationState.AI_RECOMMENDATION);
        return aiResponse;
      }

      return {
        text: 'Please select a valid category from the menu.',
        buttons: categories.map((c) => ({ id: c.id, title: c.name })),
      };
    }

    await this.sessionService.updateState(userId, ConversationState.VIEWING_PRODUCTS);
    const products = await this.browsingService.listProductsByCategory(category.id);

    if (products.length === 0) {
      return {
        text: `We currently have no items in ${category.name}.`,
        buttons: [{ id: 'menu', title: 'Back to Menu' }],
      };
    }

    const productList = products.map((p) => {
      const status = p.isActive ? '' : ' 🚫 (Out of Stock)';
      return `${p.name} - ₹${p.price}${status}`;
    }).join('\n');

    return {
      text: `Here are our ${category.name}:\n\n${productList}\n\nSelect a product below:`,
      buttons: products.map((p) => ({ id: p.id, title: p.name.length > 20 ? p.name.substring(0, 20) : p.name })),
    };
  }

  private async handleProductSelection(input: string, phoneNumber: string, userId: string): Promise<BotResponse> {
    const products = await this.browsingService.findAllProducts();
    
    const cleanInput = input.replace(/\s+/g, '').toLowerCase();

    // Support ID, name, or button payload matching ignoring spaces
    const product = products.find(p => 
      p.id === input || 
      p.name.replace(/\s+/g, '').toLowerCase() === cleanInput
    );

    if (!product) {
      // Attempt AI Shopping Parsing as last resort before unknown command fallback
      const aiResponse = await this.aiShoppingService.tryParseShoppingIntent(input);
      if (aiResponse) {
        await this.sessionService.updateState(userId, ConversationState.AI_RECOMMENDATION);
        return aiResponse;
      }

      return {
        text: '❌ Product not found.\n\nPlease select a product from the menu.',
        buttons: [{ id: 'menu', title: 'Show Menu' }]
      };
    }

    if (!product.isActive) {
      return {
        text: `Sorry, ${product.name} is currently out of stock.`,
        buttons: [{ id: 'menu', title: 'Show Menu' }]
      };
    }

    // Call real cartService
    await this.cartService.addItem(phoneNumber, product.id, 1);
    
    // Log as requested
    console.log('ADD_TO_CART_REQUEST', {
      productId: product.id,
      productName: product.name,
      phoneNumber
    });

    // Fetch updated cart
    const updatedCart = await this.cartService.getCart(phoneNumber);
    const itemCount = updatedCart.items.reduce((sum, item) => sum + item.quantity, 0);

    return {
      text: `🛒 Added to Cart\n\n${product.name}\n₹${product.price}\n\nItems in Cart: ${itemCount}\n\nReply cart or checkout.`,
      buttons: [
        { id: 'cart', title: 'View Cart' },
        { id: 'menu', title: 'Menu' },
        { id: 'checkout', title: 'Checkout' }
      ]
    };
  }

  private async handleShowCart(phoneNumber: string, userId: string): Promise<BotResponse> {
    await this.sessionService.updateState(userId, ConversationState.CART_REVIEW);
    const cart = await this.cartService.getCart(phoneNumber);
    const total = await this.cartService.calculateTotal(phoneNumber);

    if (cart.items.length === 0) {
      return {
        text: 'Your cart is empty. Type "menu" to browse.',
        buttons: [{ id: 'menu', title: 'Show Menu' }],
      };
    }

    // Since we don't have product names inside CartItem currently, 
    // we fetch products to correctly display names
    const products = await this.browsingService.findAllProducts();
    const productMap = new Map(products.map(p => [p.id, p]));

    const itemsText = cart.items
      .map((item) => {
        const p = productMap.get(item.productId);
        const name = p ? p.name : 'Unknown Product';
        return `${item.quantity}x ${name}\n₹${item.unitPrice * item.quantity}`;
      })
      .join('\n\n');

    return {
      text: `🛒 Your Cart\n\n━━━━━━━━━━\n\n${itemsText}\n\n━━━━━━━━━━\n\nTotal: ₹${total}\n\nCommands:\n✅ checkout\n🍔 menu`,
      buttons: [
        { id: 'checkout', title: 'Checkout' },
        { id: 'menu', title: 'Menu' }
      ],
    };
  }

  private async handleCheckout(phoneNumber: string, userId: string): Promise<BotResponse> {
    const cart = await this.cartService.getCart(phoneNumber);
    if (cart.items.length === 0) {
      return {
        text: '🛒 Your cart is empty.',
        buttons: [{ id: 'menu', title: 'Show Menu' }],
      };
    }

    await this.sessionService.updateState(userId, ConversationState.CHECKOUT);
    const totalAmount = await this.cartService.calculateTotal(phoneNumber);
    
    const products = await this.browsingService.findAllProducts();
    const productMap = new Map(products.map(p => [p.id, p]));

    const itemsText = cart.items
      .map((item) => {
        const p = productMap.get(item.productId);
        const name = p ? p.name : 'Unknown Product';
        return `${item.quantity}x ${name}\n₹${item.unitPrice * item.quantity}`;
      })
      .join('\n\n');

    return {
      text: `🧾 Order Summary\n\n━━━━━━━━━━\n\n${itemsText}\n\n━━━━━━━━━━\n\nGrand Total: ₹${totalAmount}\n\nReply:\n\nconfirm\n\nto place your order.`,
      buttons: [
        { id: 'confirm', title: 'Confirm Order' },
        { id: 'cart', title: 'Back to Cart' }
      ]
    };
  }

  private async handleCheckoutConfirm(phoneNumber: string, userId: string): Promise<BotResponse> {
    try {
      const order = await this.orderService.createOrderFromCart(userId, phoneNumber);
      
      await this.cartService.clearCart(phoneNumber);
      await this.sessionService.updateState(userId, ConversationState.IDLE);

      return {
        text: `🎉 Order Confirmed\n\nOrder #${order.orderNumber}\n\nTotal: ₹${order.totalAmount}\n\nStatus:\n🟡 ${order.status}\n\nReply orders to see history.`,
        buttons: [
          { id: 'orders', title: 'View Orders' },
          { id: 'menu', title: 'Back to Menu' }
        ]
      };
    } catch (error: any) {
      return {
        text: `❌ Order failed: ${error.message}`,
        buttons: [{ id: 'cart', title: 'View Cart' }]
      };
    }
  }

  private async handleShowOrders(userId: string): Promise<BotResponse> {
    const orders = await this.orderService.getRecentOrders(userId);
    if (orders.length === 0) {
      return { text: 'You have no past orders.', buttons: [{ id: 'menu', title: 'Show Menu' }] };
    }

    const text = '📦 Your Orders\n\nSelect an order to view its status:';
    
    const buttons = orders.map(o => ({
      id: `track ${o.orderNumber}`,
      title: `Order #${o.orderNumber}`
    }));

    return { text, buttons };
  }

  private async handleLatestOrder(userId: string): Promise<BotResponse> {
    const orders = await this.orderService.getRecentOrders(userId);
    if (orders.length === 0) {
      return { text: 'You have no past orders.', buttons: [{ id: 'menu', title: 'Show Menu' }] };
    }
    // Recent orders are sorted descending by createdAt
    const latest = orders[0];
    return this.handleTrackOrder(latest.orderNumber.toString());
  }

  private async handleTrackOrder(orderIdOrNumber: string): Promise<BotResponse> {
    const allOrders = await this.orderService.getAllOrders();
    const isNumeric = /^\d+$/.test(orderIdOrNumber);
    
    let matchedOrder = null;
    if (isNumeric) {
      const orderNum = parseInt(orderIdOrNumber, 10);
      matchedOrder = allOrders.find(o => o.orderNumber === orderNum);
    } else {
      matchedOrder = allOrders.find(o => o.id === orderIdOrNumber || o.id.startsWith(orderIdOrNumber));
    }

    if (!matchedOrder) {
      return {
        text: `❌ Order not found.`,
        buttons: [{ id: 'orders', title: 'View Orders' }]
      };
    }

    // Fetch the full order to get statusHistory and items
    const order = await this.orderService.getOrderById(matchedOrder.id);
    if (!order) {
      return {
        text: `❌ Order not found.`,
        buttons: [{ id: 'orders', title: 'View Orders' }]
      };
    }

    const timeline = (order as any).statusHistory || [];
    const items = (order as any).items || [];
    const itemCount = items.reduce((sum: number, i: any) => sum + i.quantity, 0);
    
    // Create timeline string
    let timelineText = '';
    const statuses = timeline.map((h: any) => h.status);
    
    if (statuses.length === 0) {
      timelineText = `✅ ${order.status}`;
    } else {
      timelineText = timeline.map((h: any, index: number) => {
        const isLast = index === timeline.length - 1;
        let icon = '✅';
        if (isLast && h.status === 'SHIPPED') icon = '🚚';
        if (isLast && h.status === 'DELIVERED') icon = '🎉';
        if (h.status === 'CANCELLED') icon = '❌';
        return `${icon} ${h.status}`;
      }).join('\n');
    }

    const itemsStr = items.map((i:any) => `${i.quantity}x ${i.product?.name || 'Item'}`).join('\n');
    const text = `📦 Order #${order.orderNumber}\n\nStatus:\n${order.status === 'SHIPPED' ? '🚚' : (order.status === 'DELIVERED' ? '🎉' : '✅')} ${order.status}\n\nItems:\n${itemsStr}\n\nTotal:\n₹${order.totalAmount}\n\nTimeline:\n\n${timelineText}`;

    return {
      text,
      buttons: [{ id: 'orders', title: 'All Orders' }]
    };
  }

  private async handleReorderPreview(userId: string): Promise<BotResponse> {
    const recentOrders = await this.orderService.getRecentOrders(userId);
    if (recentOrders.length === 0) {
      return { text: 'You have no past orders to reorder.', buttons: [{ id: 'menu', title: 'Show Menu' }] };
    }

    const fullOrder = await this.orderService.getOrderById(recentOrders[0].id);
    if (!fullOrder || !fullOrder.items || fullOrder.items.length === 0) {
      return { text: 'Could not find items to reorder.', buttons: [{ id: 'menu', title: 'Show Menu' }] };
    }

    const hasUnavailableItems = fullOrder.items.some((i: any) => i.product && !i.product.isActive);
    if (hasUnavailableItems) {
      return { text: 'Some items from your previous order are currently unavailable.', buttons: [{ id: 'menu', title: 'Show Menu' }] };
    }

    const itemsStr = fullOrder.items.map((i:any) => `${i.quantity}x ${i.product?.name || 'Item'}`).join('\n');
    const text = `🛒 Reorder Previous Meal?\n\n${itemsStr}\n\n₹${fullOrder.totalAmount}`;

    return {
      text,
      buttons: [
        { id: 'confirm_reorder', title: 'Confirm Reorder' },
        { id: 'browse_categories', title: 'Browse Menu' }
      ]
    };
  }

  private async handleReorderConfirm(phoneNumber: string, userId: string): Promise<BotResponse> {
    const recentOrders = await this.orderService.getRecentOrders(userId);
    if (recentOrders.length === 0) {
      return { text: 'You have no past orders to reorder.', buttons: [{ id: 'menu', title: 'Show Menu' }] };
    }

    const fullOrder = await this.orderService.getOrderById(recentOrders[0].id);
    if (!fullOrder || !fullOrder.items || fullOrder.items.length === 0) {
      return { text: 'Could not find items to reorder.', buttons: [{ id: 'menu', title: 'Show Menu' }] };
    }

    const hasUnavailableItems = fullOrder.items.some((i: any) => i.product && !i.product.isActive);
    if (hasUnavailableItems) {
      return { text: 'Some items from your previous order are currently unavailable.', buttons: [{ id: 'menu', title: 'Show Menu' }] };
    }

    await this.cartService.clearCart(phoneNumber);
    for (const item of fullOrder.items) {
      await this.cartService.addItem(phoneNumber, item.productId, item.quantity);
    }

    return this.handleShowCart(phoneNumber, userId);
  }

  private async handleProductSearch(query: string, userId: string): Promise<BotResponse> {
    console.log('PRODUCT_SEARCH', { userId, query });
    const products = await this.productSearchService.searchProducts(query);
    console.log('PRODUCT_SEARCH_RESULTS', { userId, query, count: products.length });

    if (products.length === 0) {
      return {
        text: `🔍 No products found matching:\n"${query}"\n\nTry another search term.`,
        buttons: [{ id: 'menu', title: 'Browse Menu' }]
      };
    }

    await this.sessionService.updateState(userId, ConversationState.VIEWING_PRODUCTS);
    
    const resultsStr = products.map(p => `🍔 ${p.name} - ₹${p.price}`).join('\n');
    const text = `🔍 Search Results\n\n${resultsStr}\n\nReply with a product name to add it to cart.`;

    const maxButtons = 3;
    const buttons = products.slice(0, maxButtons).map(p => ({
      id: `add_${p.id}`,
      title: p.name.substring(0, 20)
    }));

    return {
      text,
      buttons: buttons.length > 0 ? buttons : undefined
    };
  }
}
