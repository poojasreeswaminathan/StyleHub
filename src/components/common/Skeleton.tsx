import React from 'react';
import './Skeleton.css';

export const Skeleton: React.FC<{ height?: string | number; width?: string | number; className?: string }> = ({
  height = 16,
  width = '100%',
  className = '',
}) => (
  <div
    className={`skeleton ${className}`}
    style={{ height, width }}
    aria-hidden="true"
  />
);

export const ProductCardSkeleton: React.FC = () => (
  <div className="product-skeleton-card" aria-hidden="true">
    <div className="skeleton product-skeleton-img" />
    <Skeleton height={14} width="45%" />
    <Skeleton height={13} width="85%" />
    <Skeleton height={15} width="55%" />
  </div>
);
