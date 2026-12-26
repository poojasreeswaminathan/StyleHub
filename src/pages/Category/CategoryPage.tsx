import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { SlidersHorizontal, Search, X, PackageSearch } from 'lucide-react';
import { Department, FilterState, SortOption } from '../../types';
import { useCatalog } from '../../context/CatalogContext';
import { DEPARTMENT_LABELS, formatINR } from '../../utils/formatters';
import {
  applyFiltersAndSort,
  countActiveFilters,
  DEFAULT_PRICE_RANGE,
  INITIAL_FILTERS,
} from '../../utils/filters';
import { Breadcrumbs } from '../../components/common/Breadcrumbs';
import { FilterSidebar } from '../../components/filters/FilterSidebar';
import { ProductGrid } from '../../components/product/ProductGrid';
import { Drawer } from '../../components/common/Drawer';
import { Button } from '../../components/common/Button';
import { EmptyState } from '../../components/common/EmptyState';
import { TRENDING_SEARCHES } from '../../data/navigation';
import './CategoryPage.css';

interface CategoryPageProps {
  department?: Department;
  isSearchMode?: boolean;
}

export const CategoryPage: React.FC<CategoryPageProps> = ({
  department,
  isSearchMode = false,
}) => {
  const { products } = useCatalog();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialSub = searchParams.get('sub');
  const initialSort = (searchParams.get('sort') as SortOption) || 'popularity';
  const urlQuery = searchParams.get('q') || '';

  const [filters, setFilters] = useState<FilterState>(() => ({
    ...INITIAL_FILTERS,
    subCategories: initialSub ? [initialSub] : [],
  }));
  const [sortBy, setSortBy] = useState<SortOption>(initialSort);
  const [searchInput, setSearchInput] = useState(urlQuery);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  // Sync URL sub/sort/query changes
  useEffect(() => {
    const sub = searchParams.get('sub');
    const sort = searchParams.get('sort') as SortOption | null;
    setFilters({
      ...INITIAL_FILTERS,
      subCategories: sub ? [sub] : [],
    });
    if (sort) setSortBy(sort);
    setSearchInput(searchParams.get('q') || '');
  }, [department, searchParams]);

  const baseProducts = useMemo(() => {
    if (!department) return products;
    return products.filter((p) => p.department === department);
  }, [products, department]);

  const facets = useMemo(() => {
    const subSet = new Set<string>();
    const brandSet = new Set<string>();
    const sizeSet = new Set<string>();
    const colorMap = new Map<string, string>();

    baseProducts.forEach((p) => {
      subSet.add(p.subCategory);
      brandSet.add(p.brand);
      p.sizes.forEach((s) => sizeSet.add(s));
      p.colors.forEach((c) => colorMap.set(c.name, c.hex));
    });

    return {
      subCategories: Array.from(subSet).sort(),
      brands: Array.from(brandSet).sort(),
      sizes: Array.from(sizeSet),
      colors: Array.from(colorMap.entries()).map(([name, hex]) => ({ name, hex })),
    };
  }, [baseProducts]);

  const activeQuery = isSearchMode ? urlQuery : undefined;

  const filteredProducts = useMemo(
    () => applyFiltersAndSort(baseProducts, filters, sortBy, activeQuery),
    [baseProducts, filters, sortBy, activeQuery]
  );

  const activeCount = countActiveFilters(filters);

  const clearAll = () => setFilters(INITIAL_FILTERS);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchInput.trim();
    if (q) {
      setSearchParams({ q });
    } else {
      setSearchParams({});
    }
  };

  const pageTitle = isSearchMode
    ? urlQuery
      ? `Results for "${urlQuery}"`
      : 'Search STYLEHUB'
    : department
      ? `${DEPARTMENT_LABELS[department]} Fashion`
      : 'All Collections';

  return (
    <div className="container plp-page">
      <Breadcrumbs
        items={[
          { label: 'Home', to: '/' },
          { label: isSearchMode ? 'Search' : DEPARTMENT_LABELS[department ?? 'all'] },
        ]}
      />

      {isSearchMode && (
        <div>
          <form className="search-page-box" onSubmit={handleSearchSubmit}>
            <input
              type="search"
              className="form-input"
              placeholder="Search shirts, sarees, watches, brands..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
            <Button type="submit" leftIcon={<Search size={16} />}>
              Search
            </Button>
          </form>
          <div className="plp-quick-tabs">
            {TRENDING_SEARCHES.map((term) => (
              <button
                key={term}
                type="button"
                className={`plp-quick-tab ${urlQuery.toLowerCase() === term.toLowerCase() ? 'is-active' : ''}`}
                onClick={() => navigate(`/search?q=${encodeURIComponent(term)}`)}
              >
                {term}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="plp-heading-row">
        <div>
          <h1 className="plp-title">
            {pageTitle}
            <span className="plp-count tabular-nums">({filteredProducts.length} items)</span>
          </h1>
        </div>

        <div className="plp-toolbar">
          <button
            type="button"
            className="plp-filter-mobile-btn"
            onClick={() => setMobileFilterOpen(true)}
          >
            <SlidersHorizontal size={16} />
            Filters {activeCount > 0 && `(${activeCount})`}
          </button>

          <div className="plp-sort-wrap">
            <label htmlFor="sort-select">Sort by:</label>
            <select
              id="sort-select"
              className="plp-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
            >
              <option value="popularity">Popularity</option>
              <option value="newest">What's New</option>
              <option value="discount">Better Discount</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>
          </div>
        </div>
      </div>

      {/* Sub-category quick pills */}
      {!isSearchMode && facets.subCategories.length > 1 && (
        <div className="plp-quick-tabs">
          <button
            type="button"
            className={`plp-quick-tab ${filters.subCategories.length === 0 ? 'is-active' : ''}`}
            onClick={() => setFilters({ ...filters, subCategories: [] })}
          >
            All {DEPARTMENT_LABELS[department ?? 'all']}
          </button>
          {facets.subCategories.map((sub) => {
            const active = filters.subCategories.includes(sub);
            return (
              <button
                key={sub}
                type="button"
                className={`plp-quick-tab ${active ? 'is-active' : ''}`}
                onClick={() =>
                  setFilters({
                    ...filters,
                    subCategories: active ? [] : [sub],
                  })
                }
              >
                {sub}
              </button>
            );
          })}
        </div>
      )}

      {/* Active filter chips */}
      {activeCount > 0 && (
        <div className="active-chips">
          {filters.subCategories.map((s) => (
            <span key={`sub-${s}`} className="active-chip">
              {s}
              <button
                type="button"
                aria-label={`Remove ${s}`}
                onClick={() =>
                  setFilters({
                    ...filters,
                    subCategories: filters.subCategories.filter((x) => x !== s),
                  })
                }
              >
                <X size={13} />
              </button>
            </span>
          ))}
          {filters.brands.map((b) => (
            <span key={`br-${b}`} className="active-chip">
              {b}
              <button
                type="button"
                aria-label={`Remove ${b}`}
                onClick={() =>
                  setFilters({ ...filters, brands: filters.brands.filter((x) => x !== b) })
                }
              >
                <X size={13} />
              </button>
            </span>
          ))}
          {filters.sizes.map((sz) => (
            <span key={`sz-${sz}`} className="active-chip">
              Size: {sz}
              <button
                type="button"
                aria-label={`Remove size ${sz}`}
                onClick={() =>
                  setFilters({ ...filters, sizes: filters.sizes.filter((x) => x !== sz) })
                }
              >
                <X size={13} />
              </button>
            </span>
          ))}
          {filters.colors.map((c) => (
            <span key={`c-${c}`} className="active-chip">
              {c}
              <button
                type="button"
                aria-label={`Remove color ${c}`}
                onClick={() =>
                  setFilters({ ...filters, colors: filters.colors.filter((x) => x !== c) })
                }
              >
                <X size={13} />
              </button>
            </span>
          ))}
          {(filters.priceRange[0] > DEFAULT_PRICE_RANGE[0] ||
            filters.priceRange[1] < DEFAULT_PRICE_RANGE[1]) && (
            <span className="active-chip">
              {formatINR(filters.priceRange[0])} – {formatINR(filters.priceRange[1])}
              <button
                type="button"
                onClick={() => setFilters({ ...filters, priceRange: DEFAULT_PRICE_RANGE })}
              >
                <X size={13} />
              </button>
            </span>
          )}
          {filters.minDiscount > 0 && (
            <span className="active-chip">
              {filters.minDiscount}%+ Off
              <button type="button" onClick={() => setFilters({ ...filters, minDiscount: 0 })}>
                <X size={13} />
              </button>
            </span>
          )}
          <button type="button" className="filter-clear-btn" onClick={clearAll}>
            Clear All
          </button>
        </div>
      )}

      <div className="plp-layout">
        <div className="plp-sidebar-desktop">
          <FilterSidebar
            facets={facets}
            filters={filters}
            onChange={setFilters}
            onClear={clearAll}
            activeCount={activeCount}
          />
        </div>

        <div>
          {filteredProducts.length > 0 ? (
            <ProductGrid products={filteredProducts} columns={4} />
          ) : (
            <EmptyState
              icon={<PackageSearch size={34} />}
              title={
                isSearchMode && urlQuery
                  ? `No matches for "${urlQuery}"`
                  : 'No products match your filters'
              }
              description="Try clearing a few filters or exploring another popular category."
              ctaLabel={activeCount > 0 ? 'Reset Filters' : 'Explore All Styles'}
              onCtaClick={activeCount > 0 ? clearAll : undefined}
              ctaTo={activeCount > 0 ? undefined : '/shop'}
            />
          )}
        </div>
      </div>

      {/* Mobile Filter Drawer */}
      <Drawer
        isOpen={mobileFilterOpen}
        onClose={() => setMobileFilterOpen(false)}
        title="Filters"
        side="right"
        footer={
          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <Button variant="outline" fullWidth onClick={clearAll}>
              Clear
            </Button>
            <Button fullWidth onClick={() => setMobileFilterOpen(false)}>
              Apply ({filteredProducts.length})
            </Button>
          </div>
        }
      >
        <FilterSidebar
          facets={facets}
          filters={filters}
          onChange={setFilters}
          onClear={clearAll}
          activeCount={activeCount}
        />
      </Drawer>
    </div>
  );
};
