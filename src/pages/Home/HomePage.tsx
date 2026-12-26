import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Truck,
  RotateCcw,
  ShieldCheck,
  CreditCard,
  Copy,
  CheckCircle2,
} from 'lucide-react';
import { HeroCarousel } from '../../components/home/HeroCarousel';
import { ProductGrid } from '../../components/product/ProductGrid';
import { Button } from '../../components/common/Button';
import { CATEGORY_TILES, DISCOUNT_OFFERS, TOP_BRANDS } from '../../data/home';
import { useCatalog } from '../../context/CatalogContext';
import { useUI } from '../../context/UIContext';
import { isValidEmail } from '../../utils/validators';
import './HomePage.css';

export const HomePage: React.FC = () => {
  const { products } = useCatalog();
  const { showToast } = useUI();
  const [email, setEmail] = useState('');
  const [subscribed, setSubscribed] = useState(false);
  const [emailError, setEmailError] = useState('');

  const trending = useMemo(
    () => products.filter((p) => p.tags.includes('trending')).slice(0, 4),
    [products]
  );
  const bestSellers = useMemo(
    () => products.filter((p) => p.tags.includes('bestseller')).slice(0, 4),
    [products]
  );
  const newArrivals = useMemo(
    () =>
      [...products]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 4),
    [products]
  );

  const handleCopyCode = (code: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
    showToast(`Coupon ${code} copied! Apply it in your bag.`, 'success', {
      label: 'Go to Bag',
      path: '/bag',
    });
  };

  const handleNewsletter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidEmail(email)) {
      setEmailError('Please enter a valid email address.');
      return;
    }
    setEmailError('');
    setSubscribed(true);
    setEmail('');
    showToast('Welcome to STYLEHUB! Check your inbox for FIRST20.', 'success');
  };

  return (
    <>
      <HeroCarousel />

      {/* Service Promise Strip */}
      <section className="trust-strip" aria-label="Shopping benefits">
        <div className="container trust-grid">
          <div className="trust-item">
            <div className="trust-icon"><ShieldCheck size={20} /></div>
            <div>
              <strong>100% Authentic</strong>
              <span>Curated original labels</span>
            </div>
          </div>
          <div className="trust-item">
            <div className="trust-icon"><Truck size={20} /></div>
            <div>
              <strong>Free Delivery</strong>
              <span>On orders above ₹999</span>
            </div>
          </div>
          <div className="trust-item">
            <div className="trust-icon"><RotateCcw size={20} /></div>
            <div>
              <strong>14-Day Easy Returns</strong>
              <span>Instant size exchanges</span>
            </div>
          </div>
          <div className="trust-item">
            <div className="trust-icon"><CreditCard size={20} /></div>
            <div>
              <strong>Pan-India COD</strong>
              <span>19,000+ pincodes served</span>
            </div>
          </div>
        </div>
      </section>

      {/* Shop by Category */}
      <section className="section">
        <div className="container">
          <div className="section-header">
            <div>
              <p className="section-eyebrow">Curated Departments</p>
              <h2 className="section-title">Shop by Category</h2>
              <p className="section-subtitle">
                Everyday staples to festive icons for every wardrobe.
              </p>
            </div>
            <Link to="/shop" className="section-link">
              View All <ArrowRight size={15} />
            </Link>
          </div>

          <div className="category-grid">
            {CATEGORY_TILES.map((tile) => (
              <Link key={tile.id} to={tile.link} className="category-card">
                <img src={tile.image} alt={tile.label} className="category-card-img" loading="lazy" />
                <div className="category-card-overlay">
                  <span className="category-card-label">{tile.label}</span>
                  <span className="category-card-offer">{tile.offer}</span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Trending Products */}
      <section className="section section-subtle">
        <div className="container">
          <div className="section-header">
            <div>
              <p className="section-eyebrow">Most Loved Right Now</p>
              <h2 className="section-title">Trending Products</h2>
            </div>
            <Link to="/shop?sort=popularity" className="section-link">
              Explore Trending <ArrowRight size={15} />
            </Link>
          </div>
          <ProductGrid products={trending} />
        </div>
      </section>

      {/* Discount Offers */}
      <section className="section">
        <div className="container">
          <div className="section-header">
            <div>
              <p className="section-eyebrow">Exclusive Perks</p>
              <h2 className="section-title">Offers & Coupon Deals</h2>
            </div>
            <Link to="/shop?sort=discount" className="section-link">
              Max Discounts <ArrowRight size={15} />
            </Link>
          </div>

          <div className="offers-grid">
            {DISCOUNT_OFFERS.map((offer) => (
              <div
                key={offer.id}
                className="offer-card"
                style={{ background: offer.accent }}
              >
                <div>
                  <div className="offer-card-tag">{offer.tag}</div>
                  <h3 className="offer-card-title">{offer.title}</h3>
                  <p className="offer-card-desc">{offer.desc}</p>
                </div>
                <div className="offer-card-footer">
                  <button
                    type="button"
                    className="offer-code-btn"
                    onClick={() => handleCopyCode(offer.code)}
                  >
                    {offer.code} <Copy size={13} />
                  </button>
                  <Link to={offer.link} className="offer-shop-link">
                    Shop <ArrowRight size={13} />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Best Sellers */}
      <section className="section section-subtle">
        <div className="container">
          <div className="section-header">
            <div>
              <p className="section-eyebrow">Top Rated Icons</p>
              <h2 className="section-title">Best Sellers</h2>
            </div>
            <Link to="/shop?sort=popularity" className="section-link">
              See All <ArrowRight size={15} />
            </Link>
          </div>
          <ProductGrid products={bestSellers} />
        </div>
      </section>

      {/* Top Brands */}
      <section className="section">
        <div className="container">
          <div className="section-header">
            <div>
              <p className="section-eyebrow">Signature Labels</p>
              <h2 className="section-title">Top Brands in Spotlight</h2>
            </div>
            <Link to="/shop" className="section-link">
              All Brands <ArrowRight size={15} />
            </Link>
          </div>

          <div className="brands-grid">
            {TOP_BRANDS.map((brand) => (
              <Link key={brand.name} to={brand.link} className="brand-card">
                <div className="brand-card-img-wrap">
                  <img src={brand.image} alt={brand.name} className="brand-card-img" loading="lazy" />
                </div>
                <div className="brand-card-info">
                  <div className="brand-card-name">{brand.name}</div>
                  <div className="brand-card-offer">{brand.offer}</div>
                  <div className="brand-card-tagline">{brand.tagline}</div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* New Arrivals */}
      <section className="section section-subtle">
        <div className="container">
          <div className="section-header">
            <div>
              <p className="section-eyebrow">Just Dropped</p>
              <h2 className="section-title">New Arrivals</h2>
            </div>
            <Link to="/shop?sort=newest" className="section-link">
              View Latest <ArrowRight size={15} />
            </Link>
          </div>
          <ProductGrid products={newArrivals} />
        </div>
      </section>

      {/* Newsletter */}
      <section className="section">
        <div className="container">
          <div className="newsletter-box">
            <p className="section-eyebrow">STYLEHUB INSIDER</p>
            <h2 className="newsletter-title">Get 20% Off Your First Drop</h2>
            <p className="newsletter-desc">
              Early access to festive edits, limited collaborations, and curated weekly styling notes.
            </p>
            {subscribed ? (
              <div className="newsletter-success">
                <CheckCircle2 size={18} />
                Subscribed! Use code <strong>FIRST20</strong> at checkout.
              </div>
            ) : (
              <>
                <form className="newsletter-form" onSubmit={handleNewsletter} noValidate>
                  <input
                    type="email"
                    className="newsletter-input"
                    placeholder="Enter your email address"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (emailError) setEmailError('');
                    }}
                    aria-label="Email address for newsletter"
                  />
                  <Button type="submit" size="lg">
                    Subscribe
                  </Button>
                </form>
                {emailError && (
                  <p className="form-error" style={{ marginTop: 8 }}>
                    {emailError}
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      </section>
    </>
  );
};
