import React from 'react';
import './Badge.css';

interface BadgeProps {
  variant?: 'primary' | 'solid-primary' | 'dark' | 'success' | 'warning' | 'danger' | 'neutral';
  pill?: boolean;
  className?: string;
  children: React.ReactNode;
}

export const Badge: React.FC<BadgeProps> = ({
  variant = 'neutral',
  pill = false,
  className = '',
  children,
}) => {
  return (
    <span className={`badge badge-${variant} ${pill ? 'badge-pill' : ''} ${className}`}>
      {children}
    </span>
  );
};
