import { Department, Product } from '../types';

/**
 * Frontend mock service layer.
 * Replace these functions with real fetch/axios calls when a backend API is added.
 */
export const catalogService = {
  async listByDepartment(products: Product[], department?: Department): Promise<Product[]> {
    if (!department) return products;
    return products.filter((p) => p.department === department);
  },

  async findBySlug(products: Product[], slug: string): Promise<Product | undefined> {
    return products.find((p) => p.slug === slug);
  },

  async getSimilar(products: Product[], target: Product, limit = 4): Promise<Product[]> {
    const sameSub = products.filter(
      (p) => p.id !== target.id && p.subCategory === target.subCategory
    );
    const sameDept = products.filter(
      (p) =>
        p.id !== target.id &&
        p.department === target.department &&
        p.subCategory !== target.subCategory
    );
    return [...sameSub, ...sameDept].slice(0, limit);
  },
};
