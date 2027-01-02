import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Search,
  User,
  Heart,
  ShoppingBag,
  Menu,
  X,
  ChevronRight,
  LayoutDashboard,
} from 'lucide-react';
import { NAV_CATEGORIES, TRENDING_SEARCHES } from '../../data/navigation';
import { useCart } from '../../context/CartContext';
import { useWishlist } from '../../context/WishlistContext';
import { useCatalog } from '../../context/CatalogContext';
import { useAuth } from '../../context/AuthContext';
import { useUI } from '../../context/UIContext';
import { useDebounce } from '../../hooks/useDebounce';
import { formatINR } from '../../utils/formatters';
import { Drawer } from '../common/Drawer';
import './Header.css';

export const Header: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { itemCount } = useCart();
  const { wishlistCount } = useWishlist();
  const { products } = useCatalog();
  const { user } = useAuth();
  const { isMobileMenuOpen, setMobileMenuOpen } = useUI();

  const [hoveredCat, setHoveredCat] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const debouncedQuery = useDebounce(searchQuery, 180);

  useEffect(() => {
    setHoveredCat(null);
    setSearchFocused(false);
    setMobileMenuOpen(false);
  }, [location.pathname, location.search, setMobileMenuOpen]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const suggestions = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter((p) => {
        const text = `${p.name} ${p.brand} ${p.department} ${p.subCategory}`.toLowerCase();
        return text.includes(q);
      })
      .slice(0, 5);
  }, [debouncedQuery, products]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      navigate('/search');
      return;
    }
    setSearchFocused(false);
    navigate(`/search?q=${encodeURIComponent(trimmed)}`);
  };

  const handleTrendingClick = (term: string) => {
    setSearchQuery(term);
    setSearchFocused(false);
    navigate(`/search?q=${encodeURIComponent(term)}`);
  };

  const isActivePath = (path: string) =>
    location.pathname === path || location.pathname.startsWith(`${path}/`);

  return (
    <header className="site-header">
      <div className="container header-inner">
        <div className="header-left">
          <button
            className="mobile-menu-btn"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
          >
            <Menu size={22} />
          </button>

          <Link to="/" className="brand-logo" aria-label="STYLEHUB Home">
            <span className="brand-logo-frame">
              <img
                src="/assets/stylehub-logo.jpg"
                alt="STYLEHUB SH monogram logo"
                className="brand-logo-img"
              />
            </span>
            <span className="brand-logo-text">
              <span className="brand-logo-style">STYLE</span>
              <span className="brand-logo-hub">HUB</span>
            </span>
          </Link>

          <nav className="primary-nav" aria-label="Main categories">
            <div className="nav-item">
              <Link
                to="/"
                className={`nav-link ${isActivePath('/') ? 'is-active' : ''}`}
              >
                Home
              </Link>
            </div>
            {NAV_CATEGORIES.map((cat) => (
              <div
                key={cat.id}
                className="nav-item"
                onMouseEnter={() => setHoveredCat(cat.id)}
                onMouseLeave={() => setHoveredCat(null)}
              >
                <Link
                  to={cat.to}
                  className={`nav-link ${isActivePath(cat.to) ? 'is-active' : ''}`}
                >
                  {cat.label}
                  {cat.badge && <span className="nav-badge-new">{cat.badge}</span>}
                </Link>

                {hoveredCat === cat.id && (
                  <div className="mega-menu">
                    {cat.groups.map((group) => (
                      <div key={group.heading}>
                        <h4 className="mega-menu-heading">{group.heading}</h4>
                        <ul className="mega-menu-list">
                          {group.links.map((link) => (
                            <li key={link.label}>
                              <Link to={link.to}>{link.label}</Link>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
            <div className="nav-item">
              <Link
                to="/customize"
                className={`nav-link ${isActivePath('/customize') ? 'is-active' : ''}`}
                style={{ whiteSpace: 'nowrap' }}
              >
                Customize
                <span className="nav-badge-new">NEW</span>
              </Link>
            </div>
            <div className="nav-item">
              <Link
                to="/about"
                className={`nav-link ${isActivePath('/about') ? 'is-active' : ''}`}
                style={{ whiteSpace: 'nowrap' }}
              >
                About Us
              </Link>
            </div>
          </nav>
        </div>

        {/* Desktop Search */}
        <div className="header-search-wrap" ref={searchWrapRef}>
          <form className="header-search-form" onSubmit={handleSearchSubmit} role="search">
            <Search size={17} className="header-search-icon" />
            <input
              type="search"
              className="header-search-input"
              placeholder="Search for brands, kurtas, dresses, watches..."
              value={searchQuery}
              onFocus={() => setSearchFocused(true)}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search products"
            />
            {searchQuery && (
              <button
                type="button"
                className="header-search-clear"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
              >
                <X size={15} />
              </button>
            )}
          </form>

          {searchFocused && (
            <div className="search-dropdown">
              {!debouncedQuery.trim() ? (
                <>
                  <div className="search-dropdown-label">Trending Searches</div>
                  <div className="search-trending-chips">
                    {TRENDING_SEARCHES.map((term) => (
                      <button
                        key={term}
                        type="button"
                        className="search-chip"
                        onClick={() => handleTrendingClick(term)}
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                </>
              ) : suggestions.length > 0 ? (
                <>
                  <div className="search-dropdown-label">Top Matches</div>
                  {suggestions.map((item) => (
                    <Link
                      key={item.id}
                      to={`/product/${item.slug}`}
                      className="search-result-row"
                      onClick={() => setSearchFocused(false)}
                    >
                      <img src={item.images[0]} alt={item.name} className="search-result-thumb" />
                      <div className="search-result-meta">
                        <div className="search-result-brand">{item.brand}</div>
                        <div className="search-result-name">{item.name}</div>
                      </div>
                      <span className="search-result-price tabular-nums">
                        {formatINR(item.price)}
                      </span>
                    </Link>
                  ))}
                  <Link
                    to={`/search?q=${encodeURIComponent(debouncedQuery.trim())}`}
                    className="search-view-all"
                    onClick={() => setSearchFocused(false)}
                  >
                    View all results for "{debouncedQuery.trim()}"
                  </Link>
                </>
              ) : (
                <div className="search-dropdown-label">
                  No instant matches for "{debouncedQuery.trim()}" — press Enter to search.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="header-actions">
          <Link to={user ? '/profile' : '/login'} className="header-action-btn" aria-label="Profile">
            <User size={20} strokeWidth={1.9} />
            <span className="header-action-label">{user ? 'Profile' : 'Sign In'}</span>
          </Link>

          <Link to="/wishlist" className="header-action-btn" aria-label="Wishlist">
            <Heart size={20} strokeWidth={1.9} />
            {wishlistCount > 0 && <span className="header-badge-count">{wishlistCount}</span>}
            <span className="header-action-label">Wishlist</span>
          </Link>

          <Link to="/bag" className="header-action-btn" aria-label="Shopping Bag">
            <ShoppingBag size={20} strokeWidth={1.9} />
            {itemCount > 0 && <span className="header-badge-count">{itemCount}</span>}
            <span className="header-action-label">Bag</span>
          </Link>
        </div>
      </div>

      {/* Mobile Search Strip */}
      <div className="mobile-search-bar">
        <form className="header-search-form" onSubmit={handleSearchSubmit} role="search">
          <Search size={16} className="header-search-icon" />
          <input
            type="search"
            className="header-search-input"
            placeholder="Search STYLEHUB..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search products on mobile"
          />
        </form>
      </div>

      {/* Mobile Nav Drawer */}
      <Drawer
        isOpen={isMobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        title="Explore STYLEHUB"
        side="left"
      >
        <div className="mobile-nav-group">
          <Link to="/" className="mobile-nav-cat">
            <span>Home</span>
            <ChevronRight size={18} color="#9aa0ae" />
          </Link>
          {NAV_CATEGORIES.map((cat) => (
            <Link key={cat.id} to={cat.to} className="mobile-nav-cat">
              <span>
                {cat.label}
                {cat.badge && <span className="nav-badge-new" style={{ marginLeft: 6 }}>{cat.badge}</span>}
              </span>
              <ChevronRight size={18} color="#9aa0ae" />
            </Link>
          ))}
          <Link to="/customize" className="mobile-nav-cat">
            <span>
              Customize
              <span className="nav-badge-new" style={{ marginLeft: 6 }}>NEW</span>
            </span>
            <ChevronRight size={18} color="#9aa0ae" />
          </Link>
          <Link to="/shop" className="mobile-nav-cat">
            <span>All Products</span>
            <ChevronRight size={18} color="#9aa0ae" />
          </Link>
          <Link to="/about" className="mobile-nav-cat">
            <span>About Us</span>
            <ChevronRight size={18} color="#9aa0ae" />
          </Link>
        </div>

        <div className="mobile-nav-quick-links">
          <Link to={user ? '/profile' : '/login'} className="mobile-nav-quick">
            <User size={16} />
            <span>{user ? 'My Profile' : 'Sign In'}</span>
          </Link>
          <Link to="/wishlist" className="mobile-nav-quick">
            <Heart size={16} />
            <span>Wishlist ({wishlistCount})</span>
          </Link>
          <Link to="/bag" className="mobile-nav-quick">
            <ShoppingBag size={16} />
            <span>Bag ({itemCount})</span>
          </Link>
          <Link to="/admin" className="mobile-nav-quick">
            <LayoutDashboard size={16} />
            <span>Admin UI</span>
          </Link>
        </div>
      </Drawer>
    </header>
  );
};
