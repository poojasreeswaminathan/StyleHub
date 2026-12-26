import React from 'react';
import { FilterState } from '../../types';
import { formatINR } from '../../utils/formatters';
import { DEFAULT_PRICE_RANGE } from '../../utils/filters';
import './FilterSidebar.css';

interface Facets {
  subCategories: string[];
  brands: string[];
  sizes: string[];
  colors: { name: string; hex: string }[];
}

interface FilterSidebarProps {
  facets: Facets;
  filters: FilterState;
  onChange: (next: FilterState) => void;
  onClear: () => void;
  activeCount: number;
}

const DISCOUNT_OPTIONS = [10, 20, 30, 40, 50];
const PRICE_PRESETS: { label: string; range: [number, number] }[] = [
  { label: 'All Prices', range: DEFAULT_PRICE_RANGE },
  { label: 'Under ₹1,000', range: [0, 1000] },
  { label: '₹1,000 – ₹2,500', range: [1000, 2500] },
  { label: '₹2,500 – ₹5,000', range: [2500, 5000] },
  { label: 'Above ₹5,000', range: [5000, 15000] },
];

export const FilterSidebar: React.FC<FilterSidebarProps> = ({
  facets,
  filters,
  onChange,
  onClear,
  activeCount,
}) => {
  const toggleItem = (
    key: 'subCategories' | 'brands' | 'sizes' | 'colors',
    value: string
  ) => {
    const current = filters[key];
    const next = current.includes(value)
      ? current.filter((v) => v !== value)
      : [...current, value];
    onChange({ ...filters, [key]: next });
  };

  return (
    <aside className="filter-sidebar" aria-label="Product filters">
      <div className="filter-header">
        <span className="filter-title">
          Filters {activeCount > 0 && `(${activeCount})`}
        </span>
        {activeCount > 0 && (
          <button type="button" className="filter-clear-btn" onClick={onClear}>
            Clear All
          </button>
        )}
      </div>

      {/* Category */}
      {facets.subCategories.length > 0 && (
        <div className="filter-group">
          <h4 className="filter-group-heading">Category</h4>
          <div className="filter-options">
            {facets.subCategories.map((sub) => (
              <label key={sub} className="filter-checkbox">
                <input
                  type="checkbox"
                  checked={filters.subCategories.includes(sub)}
                  onChange={() => toggleItem('subCategories', sub)}
                />
                <span>{sub}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Brand */}
      {facets.brands.length > 0 && (
        <div className="filter-group">
          <h4 className="filter-group-heading">Brand</h4>
          <div className="filter-options">
            {facets.brands.map((brand) => (
              <label key={brand} className="filter-checkbox">
                <input
                  type="checkbox"
                  checked={filters.brands.includes(brand)}
                  onChange={() => toggleItem('brands', brand)}
                />
                <span>{brand}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Price */}
      <div className="filter-group">
        <h4 className="filter-group-heading">Price</h4>
        <div className="filter-price-inputs">
          <input
            type="range"
            min={500}
            max={15000}
            step={500}
            value={filters.priceRange[1]}
            onChange={(e) =>
              onChange({
                ...filters,
                priceRange: [filters.priceRange[0], Number(e.target.value)],
              })
            }
            className="filter-range"
            aria-label="Maximum price"
          />
          <div className="filter-price-labels tabular-nums">
            <span>{formatINR(filters.priceRange[0])}</span>
            <span>Up to {formatINR(filters.priceRange[1])}</span>
          </div>
          <div className="filter-options" style={{ marginTop: 6 }}>
            {PRICE_PRESETS.map((preset) => {
              const selected =
                filters.priceRange[0] === preset.range[0] &&
                filters.priceRange[1] === preset.range[1];
              return (
                <label key={preset.label} className="filter-radio">
                  <input
                    type="radio"
                    name="price-preset"
                    checked={selected}
                    onChange={() => onChange({ ...filters, priceRange: preset.range })}
                  />
                  <span>{preset.label}</span>
                </label>
              );
            })}
          </div>
        </div>
      </div>

      {/* Size */}
      {facets.sizes.length > 0 && (
        <div className="filter-group">
          <h4 className="filter-group-heading">Size</h4>
          <div className="filter-size-grid">
            {facets.sizes.map((size) => {
              const selected = filters.sizes.includes(size);
              return (
                <button
                  key={size}
                  type="button"
                  className={`filter-size-pill ${selected ? 'is-selected' : ''}`}
                  onClick={() => toggleItem('sizes', size)}
                >
                  {size}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Color */}
      {facets.colors.length > 0 && (
        <div className="filter-group">
          <h4 className="filter-group-heading">Color</h4>
          <div className="filter-options">
            {facets.colors.map((color) => (
              <label key={color.name} className="filter-checkbox">
                <input
                  type="checkbox"
                  checked={filters.colors.includes(color.name)}
                  onChange={() => toggleItem('colors', color.name)}
                />
                <span
                  className="filter-color-dot"
                  style={{ backgroundColor: color.hex }}
                />
                <span>{color.name}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Discount */}
      <div className="filter-group">
        <h4 className="filter-group-heading">Discount Range</h4>
        <div className="filter-options">
          <label className="filter-radio">
            <input
              type="radio"
              name="discount"
              checked={filters.minDiscount === 0}
              onChange={() => onChange({ ...filters, minDiscount: 0 })}
            />
            <span>All Discounts</span>
          </label>
          {DISCOUNT_OPTIONS.map((pct) => (
            <label key={pct} className="filter-radio">
              <input
                type="radio"
                name="discount"
                checked={filters.minDiscount === pct}
                onChange={() => onChange({ ...filters, minDiscount: pct })}
              />
              <span>{pct}% and above</span>
            </label>
          ))}
        </div>
      </div>
    </aside>
  );
};
