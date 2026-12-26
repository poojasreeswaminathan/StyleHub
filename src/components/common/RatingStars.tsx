import React from 'react';
import { Star } from 'lucide-react';
import { formatCompactNumber } from '../../utils/formatters';
import './RatingStars.css';

interface RatingChipProps {
  rating: number;
  count?: number;
  className?: string;
}

export const RatingChip: React.FC<RatingChipProps> = ({ rating, count, className = '' }) => (
  <span className={`rating-chip ${className}`}>
    <span>{rating.toFixed(1)}</span>
    <Star size={11} className="rating-chip-star" />
    {typeof count === 'number' && (
      <>
        <span className="rating-chip-divider">|</span>
        <span className="rating-chip-count">{formatCompactNumber(count)}</span>
      </>
    )}
  </span>
);

interface RatingStarsProps {
  rating: number;
  size?: number;
}

export const RatingStars: React.FC<RatingStarsProps> = ({ rating, size = 14 }) => (
  <span className="rating-stars-row" aria-label={`Rated ${rating} out of 5`}>
    {[1, 2, 3, 4, 5].map((star) => (
      <Star
        key={star}
        size={size}
        className={star <= Math.round(rating) ? 'rating-star-filled' : 'rating-star-empty'}
      />
    ))}
  </span>
);
