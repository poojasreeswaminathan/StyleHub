import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Tag, ArrowRight } from 'lucide-react';
import { HERO_SLIDES } from '../../data/home';
import { Button } from '../common/Button';
import './HeroCarousel.css';

export const HeroCarousel: React.FC = () => {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      setActive((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [paused]);

  const goPrev = () =>
    setActive((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length);
  const goNext = () => setActive((prev) => (prev + 1) % HERO_SLIDES.length);

  return (
    <section
      className="hero-carousel"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-label="Featured seasonal collections"
    >
      <div
        className="hero-track"
        style={{ transform: `translateX(-${active * 100}%)` }}
      >
        {HERO_SLIDES.map((slide) => (
          <div key={slide.id} className="hero-slide">
            <img src={slide.image} alt={slide.title} className="hero-slide-img" />
            <div className="hero-slide-scrim" />
            <div className="container">
              <div className="hero-content">
                <span className="hero-eyebrow">{slide.eyebrow}</span>
                <h1 className="hero-title">{slide.title}</h1>
                <p className="hero-subtitle">{slide.subtitle}</p>
                <div className="hero-offer-pill">
                  <Tag size={12} />
                  {slide.offerTag}
                </div>
                <div className="hero-cta-row">
                  <Link to={slide.ctaLink}>
                    <Button size="lg" rightIcon={<ArrowRight size={17} />}>
                      {slide.ctaText}
                    </Button>
                  </Link>
                  {slide.secondaryCtaText && slide.secondaryCtaLink && (
                    <Link to={slide.secondaryCtaLink}>
                      <Button variant="outline" size="lg">
                        {slide.secondaryCtaText}
                      </Button>
                    </Link>
                  )}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <button
        type="button"
        className="hero-arrow hero-arrow-prev"
        onClick={goPrev}
        aria-label="Previous slide"
      >
        <ChevronLeft size={22} />
      </button>
      <button
        type="button"
        className="hero-arrow hero-arrow-next"
        onClick={goNext}
        aria-label="Next slide"
      >
        <ChevronRight size={22} />
      </button>

      <div className="hero-dots">
        {HERO_SLIDES.map((slide, idx) => (
          <button
            key={slide.id}
            type="button"
            className={`hero-dot ${idx === active ? 'is-active' : ''}`}
            onClick={() => setActive(idx)}
            aria-label={`Go to slide ${idx + 1}`}
          />
        ))}
      </div>
    </section>
  );
};
