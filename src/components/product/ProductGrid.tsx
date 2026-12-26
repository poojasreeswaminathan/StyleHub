import React from 'react';
import { Product } from '../../types';
import { ProductCard } from './ProductCard';
import { ProductCardSkeleton } from '../common/Skeleton';

interface ProductGridProps {
  products: Product[];
  loading?: boolean;
  columns?: 4 | 5;
  skeletonCount?: number;
}

export const ProductGrid: React.FC<ProductGridProps> = ({
  products,
  loading = false,
  columns = 4,
  skeletonCount = 8,
}) => {
  return (
    <div className={`product-grid ${columns === 5 ? 'cols-5' : ''}`}>
      {loading
        ? Array.from({ length: skeletonCount }).map((_, idx) => <ProductCardSkeleton key={idx} />)
        : products.map((product) => <ProductCard key={product.id} product={product} />)}
    </div>
  );
};
