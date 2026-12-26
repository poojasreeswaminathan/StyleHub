import React from 'react';
import { Compass } from 'lucide-react';
import { EmptyState } from '../../components/common/EmptyState';

export const NotFoundPage: React.FC = () => (
  <div className="container">
    <EmptyState
      icon={<Compass size={38} />}
      title="404 — Page Not Found"
      description="The style or page you're looking for doesn't exist or has moved."
      ctaLabel="Back to Home"
      ctaTo="/"
    />
  </div>
);
