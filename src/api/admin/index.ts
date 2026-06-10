import { Router, Request, Response } from 'express';

import { OrderStatusService } from '../../services/order-status.service';
import { OrderService } from '../../services/order.service';
import { ProductBrowsingService } from '../../services/product-browsing.service';
import { metricsService } from '../../services/metrics.service';
import { z } from 'zod';
import { UserRepository } from '../../repositories/user.repository';

const router = Router();
const orderStatusService = new OrderStatusService();
const orderService = new OrderService();
const productService = new ProductBrowsingService();
const userRepository = new UserRepository();

const statusSchema = z.object({
  status: z.string(),
});

const productSchema = z.object({
  name: z.string().min(1),
  categoryId: z.string().uuid(),
  price: z.number().positive(),
  description: z.string().optional(),
  stock: z.number().int().nonnegative().optional(),
  isActive: z.boolean().optional(),
});

const categorySchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
});

// USERS
router.get('/users', async (req: Request, res: Response) => {
  try {
    const users = await userRepository.findAllWithOrderCount();
    res.json(users);
  } catch (error) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// ORDERS
router.get('/orders', async (req: Request, res: Response) => {
  try {
    const orders = await orderService.getAllOrders();
    res.json({ orders });
  } catch (error) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

router.post('/orders/:id/status', async (req: Request, res: Response) => {
  try {
    const parseResult = statusSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({ error: parseResult.error.errors });
    }

    const { status } = parseResult.data;
    const orderId = req.params.id;

    const updatedOrder = await orderStatusService.updateOrderStatus(orderId, status);
    res.json({ success: true, order: updatedOrder });
  } catch (error: any) {
    console.error('Error updating order status:', error);
    res.status(400).json({ error: error.message });
  }
});

// PRODUCTS
router.get('/products', async (req: Request, res: Response) => {
  try {
    const products = await productService.findAllProducts();
    res.json({ products });
  } catch (error) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

router.post('/products', async (req: Request, res: Response) => {
  try {
    const parseResult = productSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({ error: parseResult.error.errors });
    }
    const product = await productService.createProduct(parseResult.data);
    res.json({ product });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

router.put('/products/:id', async (req: Request, res: Response) => {
  try {
    const parseResult = productSchema.partial().safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({ error: parseResult.error.errors });
    }
    const product = await productService.updateProduct(req.params.id, parseResult.data);
    res.json({ product });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

router.delete('/products/:id', async (req: Request, res: Response) => {
  try {
    await productService.deleteProduct(req.params.id);
    res.json({ success: true });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

// CATEGORIES
router.get('/categories', async (req: Request, res: Response) => {
  try {
    const categories = await productService.listCategories();
    res.json({ categories });
  } catch (error) {
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

router.post('/categories', async (req: Request, res: Response) => {
  try {
    const parseResult = categorySchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({ error: parseResult.error.errors });
    }
    const category = await productService.createCategory(parseResult.data);
    res.json({ category });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

router.put('/categories/:id', async (req: Request, res: Response) => {
  try {
    const parseResult = categorySchema.partial().safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({ error: parseResult.error.errors });
    }
    const category = await productService.updateCategory(req.params.id, parseResult.data);
    res.json({ category });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

router.delete('/categories/:id', async (req: Request, res: Response) => {
  try {
    await productService.deleteCategory(req.params.id);
    res.json({ success: true });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

// METRICS
router.get('/metrics', (req: Request, res: Response) => {
  res.json(metricsService.getMetrics());
});

export const adminRoutes = router;
