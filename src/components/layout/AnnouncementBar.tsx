import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import './AnnouncementBar.css';

const MESSAGES = [
  {
    text: 'Flat 20% Off on your first order — use code',
    code: 'FIRST20',
    linkLabel: 'Shop Now',
    to: '/women',
  },
  {
    text: 'Free Express Delivery across India on orders above ₹999',
    linkLabel: 'Explore Trends',
    to: '/shop',
  },
  {
    text: 'End of Season Sale: Up to 60% Off on Men, Women & Kids',
    code: 'STYLE500',
    linkLabel: 'Grab Deals',
    to: '/shop?sort=discount',
  },
];

export const AnnouncementBar: React.FC = () => {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % MESSAGES.length);
    }, 4500);
    return () => window.clearInterval(id);
  }, []);

  const current = MESSAGES[index];

  return (
    <div className="announcement-bar" role="region" aria-label="Promotional announcements">
      <div className="announcement-inner" key={index}>
        <Sparkles size={13} color="#ff6b8f" />
        <span>{current.text}</span>
        {current.code && <span className="announcement-code">{current.code}</span>}
        <Link to={current.to} className="announcement-link">
          {current.linkLabel}
        </Link>
      </div>
    </div>
  );
};
