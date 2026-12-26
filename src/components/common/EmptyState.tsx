import React from 'react';
import { Link } from 'react-router-dom';
import { Button } from './Button';
import './EmptyState.css';

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  ctaLabel?: string;
  ctaTo?: string;
  onCtaClick?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  ctaLabel,
  ctaTo,
  onCtaClick,
}) => (
  <div className="empty-state">
    <div className="empty-state-icon">{icon}</div>
    <h2 className="empty-state-title">{title}</h2>
    <p className="empty-state-desc">{description}</p>
    {ctaLabel && ctaTo && (
      <Link to={ctaTo}>
        <Button size="lg">{ctaLabel}</Button>
      </Link>
    )}
    {ctaLabel && !ctaTo && onCtaClick && (
      <Button size="lg" onClick={onCtaClick}>
        {ctaLabel}
      </Button>
    )}
  </div>
);
