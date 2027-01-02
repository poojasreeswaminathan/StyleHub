import React from 'react';
import { Link } from 'react-router-dom';
import {
  Instagram,
  Facebook,
  Twitter,
  Youtube,
  ShieldCheck,
  RotateCcw,
  Truck,
} from 'lucide-react';
import './Footer.css';

export const Footer: React.FC = () => {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div className="footer-col-brand">
            <Link to="/" className="footer-brand">
              <span className="brand-logo-mark">S</span>
              <span>
                STYLEHUB<span className="brand-logo-dot">.</span>
              </span>
            </Link>
            <p className="footer-brand-desc">
              Your destination for modern Indian and global fashion across Men, Women, Kids,
              Beauty & Accessories. Curated quality, effortless style.
            </p>
            <div className="footer-socials">
              <a href="https://instagram.com" target="_blank" rel="noreferrer" className="footer-social-link" aria-label="Instagram">
                <Instagram size={16} />
              </a>
              <a href="https://facebook.com" target="_blank" rel="noreferrer" className="footer-social-link" aria-label="Facebook">
                <Facebook size={16} />
              </a>
              <a href="https://twitter.com" target="_blank" rel="noreferrer" className="footer-social-link" aria-label="Twitter">
                <Twitter size={16} />
              </a>
              <a href="https://youtube.com" target="_blank" rel="noreferrer" className="footer-social-link" aria-label="YouTube">
                <Youtube size={16} />
              </a>
            </div>
          </div>

          <div>
            <h4 className="footer-col-title">Online Shopping</h4>
            <ul className="footer-links">
              <li><Link to="/men">Men</Link></li>
              <li><Link to="/women">Women</Link></li>
              <li><Link to="/kids">Kids</Link></li>
              <li><Link to="/beauty">Beauty</Link></li>
              <li><Link to="/accessories">Accessories</Link></li>
              <li><Link to="/customize">Customize T-Shirt</Link></li>
              <li><Link to="/shop?sort=discount">Offers & Sale</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="footer-col-title">Customer Account</h4>
            <ul className="footer-links">
              <li><Link to="/profile">My Profile</Link></li>
              <li><Link to="/profile?tab=orders">Track Orders</Link></li>
              <li><Link to="/wishlist">Wishlist</Link></li>
              <li><Link to="/bag">Shopping Bag</Link></li>
              <li><Link to="/login">Sign In / Register</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="footer-col-title">Company & Store</h4>
            <ul className="footer-links">
              <li><Link to="/about">About Us</Link></li>
              <li><Link to="/shop?sort=newest">New Arrivals</Link></li>
              <li><Link to="/shop?sort=popularity">Best Sellers</Link></li>
              <li><Link to="/admin">Admin Dashboard</Link></li>
              <li><Link to="/search?q=Kurta">Ethnic Edit</Link></li>
              <li><Link to="/search?q=Festive">Festive Picks</Link></li>
            </ul>
          </div>

          <div className="footer-promises">
            <div className="footer-promise">
              <ShieldCheck size={20} className="footer-promise-icon" />
              <div>
                <strong>100% Original Styles</strong>
                <span>Verified quality across all curated labels.</span>
              </div>
            </div>
            <div className="footer-promise">
              <RotateCcw size={20} className="footer-promise-icon" />
              <div>
                <strong>Easy 14-Day Returns</strong>
                <span>Hassle-free returns and size exchanges.</span>
              </div>
            </div>
            <div className="footer-promise">
              <Truck size={20} className="footer-promise-icon" />
              <div>
                <strong>Pan-India Delivery</strong>
                <span>Free express shipping above ₹999.</span>
              </div>
            </div>
          </div>
        </div>

        <div className="footer-bottom">
          <p>
            © {new Date().getFullYear()} STYLEHUB Fashion Pvt. Ltd. All rights reserved.{' '}
            <span style={{ color: '#b45309', fontWeight: 600 }}>
              Frontend Demo Storefront (Local State Only)
            </span>
          </p>
          <div className="footer-badges">
            <span className="footer-pay-pill">UPI</span>
            <span className="footer-pay-pill">Visa</span>
            <span className="footer-pay-pill">Mastercard</span>
            <span className="footer-pay-pill">RuPay</span>
            <span className="footer-pay-pill">Net Banking</span>
            <span className="footer-pay-pill">COD</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
