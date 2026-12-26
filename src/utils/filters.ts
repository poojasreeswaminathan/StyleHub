import { FilterState, Product, SortOption } from '../types';

export const DEFAULT_PRICE_RANGE: [number, number] = [0, 15000];

export const INITIAL_FILTERS: FilterState = {
  subCategories: [],
  brands: [],
  sizes: [],
  colors: [],
  priceRange: DEFAULT_PRICE_RANGE,
  minDiscount: 0,
  minRating: 0,
};

export const applyFiltersAndSort = (
  products: Product[],
  filters: FilterState,
  sortBy: SortOption,
  searchQuery?: string
): Product[] => {
  const query = searchQuery?.trim().toLowerCase() ?? '';

  const filtered = products.filter((p) => {
    if (query) {
      const haystack = [
        p.name,
        p.brand,
        p.department,
        p.subCategory,
        p.description,
        p.fabric,
        ...p.colors.map((c) => c.name),
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    if (filters.subCategories.length > 0 && !filters.subCategories.includes(p.subCategory)) {
      return false;
    }

    if (filters.brands.length > 0 && !filters.brands.includes(p.brand)) {
      return false;
    }

    if (filters.sizes.length > 0 && !p.sizes.some((s) => filters.sizes.includes(s))) {
      return false;
    }

    if (
      filters.colors.length > 0 &&
      !p.colors.some((c) => filters.colors.includes(c.name))
    ) {
      return false;
    }

    if (p.price < filters.priceRange[0] || p.price > filters.priceRange[1]) {
      return false;
    }

    if (filters.minDiscount > 0 && p.discountPercent < filters.minDiscount) {
      return false;
    }

    if (filters.minRating > 0 && p.rating < filters.minRating) {
      return false;
    }

    return true;
  });

  return [...filtered].sort((a, b) => {
    switch (sortBy) {
      case 'price-asc':
        return a.price - b.price;
      case 'price-desc':
        return b.price - a.price;
      case 'discount':
        return b.discountPercent - a.discountPercent;
      case 'newest':
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      case 'popularity':
      default:
        return b.reviewCount * b.rating - a.reviewCount * a.rating;
    }
  });
};

export const countActiveFilters = (filters: FilterState): number => {
  let count = 0;
  count += filters.subCategories.length;
  count += filters.brands.length;
  count += filters.sizes.length;
  count += filters.colors.length;
  if (filters.priceRange[0] > DEFAULT_PRICE_RANGE[0] || filters.priceRange[1] < DEFAULT_PRICE_RANGE[1]) {
    count += 1;
  }
  if (filters.minDiscount > 0) count += 1;
  if (filters.minRating > 0) count += 1;
  return count;
};
