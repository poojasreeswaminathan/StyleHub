import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Sparkles,
  Target,
  Eye,
  ShieldCheck,
  Tag,
  ShoppingBag,
  Lock,
  MapPin,
  Mail,
  Phone,
  Clock,
  CheckCircle2,
  Send,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { CATEGORY_TILES } from '../../data/home';
import { useUI } from '../../context/UIContext';
import { isValidEmail } from '../../utils/validators';
import { Breadcrumbs } from '../../components/common/Breadcrumbs';
import { Button } from '../../components/common/Button';
import './AboutPage.css';

const WHY_CHOOSE_ITEMS = [
  {
    icon: ShieldCheck,
    title: 'Quality',
    description:
      'Every garment and accessory is thoughtfully sourced and quality-checked for durable fabrics, clean tailoring, and lasting comfort.',
  },
  {
    icon: Tag,
    title: 'Affordable Fashion',
    description:
      'Elevated styles inspired by runway and street trends at transparent INR pricing, seasonal discounts, and member-friendly offers.',
  },
  {
    icon: ShoppingBag,
    title: 'Easy Shopping',
    description:
      'Fast category discovery, smart filters, Indian size guides, effortless wishlist management, and quick 14-day returns.',
  },
  {
    icon: Lock,
    title: 'Secure Payments',
    description:
      'Flexible online payment options alongside Cash on Delivery, backed by transparent order tracking and reliable checkout.',
  },
];

const CATEGORY_COPY: Record<string, string> = {
  men: 'Tailored shirts, tees, structured blazers, jackets, denim, and everyday footwear.',
  women: 'Effortless midi dresses, heirloom sarees, chikankari sets, co-ords, and heels.',
  kids: 'Breathable cotton party wear, playful co-ords, cozy outerwear, and festive sets.',
};

export const AboutPage: React.FC = () => {
  const { showToast } = useUI();

  const showcaseCategories = useMemo(
    () => CATEGORY_TILES.filter((t) => ['men', 'women', 'kids'].includes(t.department)),
    []
  );

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [submittedInfo, setSubmittedInfo] = useState<{ id: string } | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(
    () => `contact-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  );

  const apiBase = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSending) return;

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedSubject = subject.trim();
    const trimmedMessage = message.trim();

    if (trimmedName.length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!isValidEmail(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (trimmedSubject.length < 3) {
      setError('Please enter a subject (at least 3 characters).');
      return;
    }
    if (trimmedMessage.length < 10) {
      setError('Please share a message of at least 10 characters.');
      return;
    }

    setError('');
    setIsSending(true);

    try {
      const res = await fetch(`${apiBase}/api/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          email: trimmedEmail,
          subject: trimmedSubject,
          message: trimmedMessage,
          idempotencyKey,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok || !data?.id) {
        const msg =
          (data && typeof data.error === 'string' && data.error) ||
          `Unable to send your message right now (HTTP ${res.status}).`;
        throw new Error(msg);
      }

      setSubmittedInfo({ id: String(data.id) });
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
      setIdempotencyKey(`contact-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
      showToast('Message sent successfully! We will reply to your email soon.', 'success');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not reach the email server. Please make sure npm run server is running.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="about-page">
      {/* Breadcrumbs */}
      <div className="container">
        <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'About Us' }]} />
      </div>

      {/* Hero Section */}
      <section className="about-hero" aria-labelledby="about-hero-heading">
        <img
          src="/images/hero/hero-editorial.jpg"
          alt="Style Hub editorial fashion collection"
          className="about-hero-img"
        />
        <div className="about-hero-scrim" />
        <div className="container">
          <div className="about-hero-content about-animate">
            <p className="section-eyebrow">About Style Hub</p>
            <h1 id="about-hero-heading" className="about-hero-title">
              Discover Your Style with <span>Style Hub</span>
            </h1>
            <p className="about-hero-desc">
              A modern Indian fashion destination bringing curated styles for Men, Women, Kids,
              Beauty, and Accessories together in one seamless shopping experience.
            </p>
            <div className="about-hero-actions">
              <Link to="/shop">
                <Button size="lg" rightIcon={<ArrowRight size={17} />}>
                  Explore Collections
                </Button>
              </Link>
              <a href="#contact">
                <Button variant="outline" size="lg">
                  Contact Us
                </Button>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Brand Highlights Bar */}
      <section className="about-stats-bar" aria-label="Style Hub highlights">
        <div className="container about-stats-grid">
          <div className="about-stat">
            <strong>5</strong>
            <span>Curated Departments</span>
          </div>
          <div className="about-stat">
            <strong>19,000+</strong>
            <span>Indian Pincodes Served</span>
          </div>
          <div className="about-stat">
            <strong>14 Days</strong>
            <span>Easy Returns & Exchanges</span>
          </div>
          <div className="about-stat">
            <strong>100%</strong>
            <span>Quality-Checked Styles</span>
          </div>
        </div>
      </section>

      {/* Our Story & Who We Are */}
      <section className="section">
        <div className="container about-story-grid">
          <div className="about-story-media about-animate">
            <img
              src="/images/hero/hero-festive.jpg"
              alt="Contemporary festive ethnic fashion at Style Hub"
              loading="lazy"
            />
            <div className="about-story-badge">
              <Sparkles size={16} color="#ff3f6c" />
              <span>Curated for Modern Indian Wardrobes</span>
            </div>
          </div>

          <div className="about-animate about-animate-delay-1">
            <p className="section-eyebrow">Our Story</p>
            <h2 className="section-title">Crafted Around Everyday Confidence</h2>
            <p className="about-prose">
              Style Hub started with a simple idea: great fashion should feel effortless,
              accessible, and genuinely expressive. Inspired by the energy of India&apos;s evolving
              wardrobe, we set out to bridge timeless ethnic craftsmanship with sharp, contemporary
              silhouettes.
            </p>
            <p className="about-prose">
              From breathable linen shirts for sunny weekdays to handloom-inspired festive drapes
              and playful organic cotton outfits for kids, every piece in our catalog is chosen to
              look good, fit comfortably, and last season after season.
            </p>

            <div className="about-who-block">
              <h3 className="about-who-title">Who We Are</h3>
              <p className="about-prose" style={{ marginTop: 0 }}>
                We are a passionate team of fashion curators, designers, and technologists building
                a refined online-and-retail shopping destination for families, young professionals,
                and trendsetters across India.
              </p>
              <div className="about-who-pills">
                <span className="about-who-pill">Indian Sizes & Fit</span>
                <span className="about-who-pill">Contemporary Design</span>
                <span className="about-who-pill">Customer First</span>
                <span className="about-who-pill">Omnichannel Ready</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Our Mission & Our Vision */}
      <section className="section section-subtle">
        <div className="container">
          <div className="section-header">
            <div>
              <p className="section-eyebrow">What Drives Us</p>
              <h2 className="section-title">Our Mission &amp; Vision</h2>
            </div>
          </div>

          <div className="about-mv-grid">
            <article className="about-mv-card about-animate">
              <div className="about-mv-icon">
                <Target size={24} />
              </div>
              <h3>Our Mission</h3>
              <p>
                To make trend-forward, well-crafted fashion effortlessly accessible to every
                household in India—pairing honest INR pricing with a smooth, trustworthy shopping
                experience from discovery to doorstep.
              </p>
            </article>

            <article className="about-mv-card is-vision about-animate about-animate-delay-1">
              <div className="about-mv-icon">
                <Eye size={24} />
              </div>
              <h3>Our Vision</h3>
              <p>
                To become a beloved lifestyle destination where individuality meets timeless
                style—celebrating modern Indian identity while setting high standards for quality,
                service, and digital retail innovation.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* Why Choose Us */}
      <section className="section">
        <div className="container">
          <div className="section-header">
            <div>
              <p className="section-eyebrow">The Style Hub Promise</p>
              <h2 className="section-title">Why Choose Us</h2>
              <p className="section-subtitle">
                Everything we do is designed to make dressing well simple and enjoyable.
              </p>
            </div>
          </div>

          <div className="about-why-grid">
            {WHY_CHOOSE_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <article key={item.title} className="about-why-card about-animate">
                  <div className="about-why-icon">
                    <Icon size={22} />
                  </div>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Categories Showcase: Men, Women, Kids */}
      <section className="section section-subtle">
        <div className="container">
          <div className="section-header">
            <div>
              <p className="section-eyebrow">Curated Wardrobe</p>
              <h2 className="section-title">Shop Men, Women &amp; Kids</h2>
              <p className="section-subtitle">
                Explore dedicated edits thoughtfully styled for every member of the family.
              </p>
            </div>
            <Link to="/shop" className="section-link">
              View All <ArrowRight size={15} />
            </Link>
          </div>

          <div className="about-cat-grid">
            {showcaseCategories.map((cat) => (
              <Link key={cat.id} to={cat.link} className="about-cat-card">
                <img src={cat.image} alt={`${cat.label} collection`} loading="lazy" />
                <div className="about-cat-overlay">
                  <span className="about-cat-eyebrow">{cat.offer}</span>
                  <h3 className="about-cat-title">{cat.label}</h3>
                  <p className="about-cat-copy">{CATEGORY_COPY[cat.department]}</p>
                  <span className="about-cat-cta">
                    Explore {cat.label} <ArrowRight size={14} />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Contact Us Section */}
      <section id="contact" className="section">
        <div className="container">
          <div className="section-header">
            <div>
              <p className="section-eyebrow">Get In Touch</p>
              <h2 className="section-title">Contact Us</h2>
              <p className="section-subtitle">
                Questions about sizing, styling, or an order? We&apos;d love to hear from you.
              </p>
            </div>
          </div>

          <div className="about-contact-grid">
            <div className="about-contact-cards">
              <div className="about-contact-item">
                <div className="about-contact-icon">
                  <MapPin size={20} />
                </div>
                <div>
                  <strong>Flagship Store</strong>
                  <span>16th Road, Bandra West, Mumbai, Maharashtra 400050</span>
                </div>
              </div>

              <div className="about-contact-item">
                <div className="about-contact-icon">
                  <Mail size={20} />
                </div>
                <div>
                  <strong>Email Support</strong>
                  <a href="mailto:support@stylehub.in">support@stylehub.in</a>
                </div>
              </div>

              <div className="about-contact-item">
                <div className="about-contact-icon">
                  <Phone size={20} />
                </div>
                <div>
                  <strong>Customer Care</strong>
                  <a href="tel:+912240005050">+91 22 4000 5050</a>
                </div>
              </div>

              <div className="about-contact-item">
                <div className="about-contact-icon">
                  <Clock size={20} />
                </div>
                <div>
                  <strong>Store &amp; Support Hours</strong>
                  <span>Monday – Sunday, 10:00 AM – 8:30 PM IST</span>
                </div>
              </div>
            </div>

            <div className="about-contact-form-card">
              <h3 style={{ fontSize: 'var(--text-xl)', fontWeight: 800 }}>Send Us a Message</h3>
              <p style={{ fontSize: 'var(--text-sm)', color: 'var(--color-ink-muted)', marginTop: 4 }}>
                Fill out the form below and our customer care team will get back to you.
              </p>

              {submittedInfo ? (
                <div className="about-form-success" role="status">
                  <CheckCircle2 size={20} style={{ flexShrink: 0 }} />
                  <div>
                    <div style={{ fontWeight: 700 }}>
                      Your message has been sent successfully!
                    </div>
                    <div style={{ fontSize: 'var(--text-xs)', opacity: 0.9, marginTop: 2 }}>
                      Confirmation ID: {submittedInfo.id}
                    </div>
                    <button
                      type="button"
                      className="about-send-another-btn"
                      onClick={() => setSubmittedInfo(null)}
                    >
                      Send another message
                    </button>
                  </div>
                </div>
              ) : (
                <form className="about-contact-form" onSubmit={handleContactSubmit} noValidate>
                  <div className="about-form-row">
                    <div className="form-field">
                      <label htmlFor="about-name" className="form-label">
                        Full Name *
                      </label>
                      <input
                        id="about-name"
                        type="text"
                        className="form-input"
                        placeholder="Your name"
                        maxLength={120}
                        disabled={isSending}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="about-email" className="form-label">
                        Email Address *
                      </label>
                      <input
                        id="about-email"
                        type="email"
                        className="form-input"
                        placeholder="you@example.com"
                        maxLength={254}
                        disabled={isSending}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="form-field">
                    <label htmlFor="about-subject" className="form-label">
                      Subject *
                    </label>
                    <input
                      id="about-subject"
                      type="text"
                      className="form-input"
                      placeholder="Order help, sizing question, styling..."
                      maxLength={160}
                      disabled={isSending}
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                    />
                  </div>

                  <div className="form-field">
                    <label htmlFor="about-message" className="form-label">
                      Message *
                    </label>
                    <textarea
                      id="about-message"
                      rows={4}
                      className="form-textarea"
                      placeholder="How can we help you?"
                      maxLength={3000}
                      disabled={isSending}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                    />
                  </div>

                  {error && (
                    <div className="about-form-error" role="alert">
                      <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                      <span>{error}</span>
                    </div>
                  )}

                  <div>
                    <Button
                      type="submit"
                      size="lg"
                      disabled={isSending}
                      leftIcon={
                        isSending ? (
                          <Loader2 size={16} className="about-spin" />
                        ) : (
                          <Send size={16} />
                        )
                      }
                    >
                      {isSending ? 'Sending...' : 'Send Message'}
                    </Button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
