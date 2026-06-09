import { CategoryRepository } from '../repositories/category.repository';
import { ProductRepository } from '../repositories/product.repository';
import { Category, Product } from '@prisma/client';

export class ProductBrowsingService {
  private categoryRepository: CategoryRepository;
  private productRepository: ProductRepository;

  constructor() {
    this.categoryRepository = new CategoryRepository();
    this.productRepository = new ProductRepository();
  }

  public async listCategories(): Promise<Category[]> {
    return this.categoryRepository.findAll();
  }

  public async listProductsByCategory(categoryId: string): Promise<Product[]> {
    return this.productRepository.findByCategory(categoryId);
  }

  public async findProduct(productId: string): Promise<Product | null> {
    return this.productRepository.findById(productId);
  }

  public async findAllProducts(): Promise<Product[]> {
    return this.productRepository.findAll();
  }

  // Category Admin CRUD
  public async createCategory(data: Omit<Category, 'id'>): Promise<Category> {
    return this.categoryRepository.create(data);
  }

  public async updateCategory(id: string, data: Partial<Category>): Promise<Category> {
    return this.categoryRepository.update(id, data);
  }

  public async deleteCategory(id: string): Promise<Category> {
    return this.categoryRepository.delete(id);
  }

  // Product Admin CRUD
  public async createProduct(data: Omit<Product, 'id'>): Promise<Product> {
    return this.productRepository.create(data);
  }

  public async updateProduct(id: string, data: Partial<Product>): Promise<Product> {
    return this.productRepository.update(id, data);
  }

  public async deleteProduct(id: string): Promise<Product> {
    return this.productRepository.delete(id);
  }
}
