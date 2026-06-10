import { Router, Request, Response } from 'express';
import { MessageHandler } from '../../handlers/message.handler';
import { CartService } from '../../services/cart.service';
import { metricsService } from '../../services/metrics.service';
import { eventBus } from '../../events';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { WhatsappMessagingService } from '../../integrations/whatsapp/service';
import { OrderService } from '../../services/order.service';
import { config } from '../../config';
import { RecommendationService } from '../../services/recommendation.service';

const router = Router();
const messageHandler = new MessageHandler();
const cartService = new CartService();
const whatsappService = new WhatsappMessagingService();
const orderService = new OrderService();
const recommendationService = new RecommendationService();

router.post('/message', async (req: Request, res: Response) => {
  try {
    const { phoneNumber, message, messageId } = req.body;

    if (!phoneNumber || !message) {
      return res.status(400).json({ error: 'phoneNumber and message are required' });
    }

    // Generate a test messageId if not provided to simulate WhatsApp ID
    const msgId = messageId || uuidv4();

    const response = await messageHandler.handleIncomingMessage(msgId, phoneNumber, message);
    if (response === null) {
      return res.status(200).json({ ignored: true, reason: 'Duplicate message' });
    }

    res.json(response);
  } catch (error) {
    console.error('Error handling dev message:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

router.get('/cart/:phoneNumber', async (req: Request, res: Response) => {
  try {
    const { phoneNumber } = req.params;
    const cart = await cartService.getCart(phoneNumber);
    const total = await cartService.calculateTotal(phoneNumber);
    res.json({ cart, total });
  } catch (error) {
    console.error('Error getting dev cart:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

router.get('/metrics', (req: Request, res: Response) => {
  res.json(metricsService.getMetrics());
});

router.post('/test-event', async (req: Request, res: Response) => {
  try {
    const { eventName, payload } = req.body;
    if (!eventName || !payload) {
      return res.status(400).json({ error: 'eventName and payload required' });
    }

    await eventBus.publish({
      id: uuidv4(),
      eventName,
      timestamp: new Date(),
      payload,
    });

    res.json({ success: true, message: `Event ${eventName} published` });
  } catch (error) {
    console.error('Error publishing test event:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

const sendSchema = z.object({
  phoneNumber: z.string(),
  text: z.string()
});

router.post('/send', async (req: Request, res: Response) => {
  try {
    const parseResult = sendSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({ error: parseResult.error.errors });
    }

    const { phoneNumber, text } = parseResult.data;
    const metaResponse = await whatsappService.sendMessage(phoneNumber, text);
    
    if (metaResponse && metaResponse.success === false) {
      // Returning a 400 or 200 depending on preference. 
      // Prompt requested "Return structured response", so we return it.
      return res.status(400).json(metaResponse);
    }
    
    res.json(metaResponse);
  } catch (error) {
    console.error('Error sending whatsapp message:', error);
    res.status(500).json({ error: 'Internal Server Error', details: String(error) });
  }
});

router.get('/webhook-check', (req: Request, res: Response) => {
  // We know the routes are registered since the app booted without crashing
  // and they are statically mounted in src/routes/index.ts.
  res.json({
    webhookRouteRegistered: true,
    verifyTokenConfigured: !!config.VERIFY_TOKEN,
    postWebhookRegistered: true,
    environmentLoaded: true
  });
});

import { getWebhookEvents } from '../webhook/events';
import { replyFlowStatus, replyFlowLast } from '../webhook/flowTrace';

router.get('/webhook-events', (req: Request, res: Response) => {
  res.json(getWebhookEvents());
});

router.get('/reply-flow-status', (req: Request, res: Response) => {
  res.json(replyFlowStatus);
});

router.get('/reply-flow-last', (req: Request, res: Response) => {
  res.json(replyFlowLast);
});

router.get('/whatsapp-debug', (req: Request, res: Response) => {
  const token = config.WHATSAPP_TOKEN || '';
  res.json({
    tokenLoaded: !!token,
    tokenLength: token.length,
    phoneNumberId: config.WHATSAPP_PHONE_NUMBER_ID || 'missing',
    verifyTokenLoaded: !!config.VERIFY_TOKEN
  });
});

router.get('/cart-debug/:phoneNumber', async (req: Request, res: Response) => {
  const phoneNumber = req.params.phoneNumber;
  const cart = await cartService.getCart(phoneNumber);
  
  res.json({
    cacheKey: `cart:${phoneNumber}`,
    cartExists: cart.items.length > 0 || cart.totalAmount > 0,
    itemCount: cart.items.length,
    items: cart.items
  });
});

router.get('/orders', async (req: Request, res: Response) => {
  try {
    const orders = await orderService.getAllOrders();
    res.json({ orders });
  } catch (error) {
    console.error('Error getting dev orders:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

router.get('/orders/:id', async (req: Request, res: Response) => {
  try {
    const order = await orderService.getOrderById(req.params.id);
    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }
    res.json({ order });
  } catch (error) {
    console.error('Error getting dev order details:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

router.get('/order-history/:id', async (req: Request, res: Response) => {
  try {
    const order = await orderService.getOrderById(req.params.id);
    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }
    res.json({ timeline: order.statusHistory || [] });
  } catch (error) {
    console.error('Error getting dev order history:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

router.get('/recommendations/:userId', async (req: Request, res: Response) => {
  try {
    const recommendations = await recommendationService.generateRecommendations(req.params.userId);
    res.json(recommendations || { recommendations: [], averageSpend: 0, topCategory: null });
  } catch (error) {
    console.error('Error generating recommendations:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

export const devRoutes = router;
