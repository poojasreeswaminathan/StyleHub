import { Department } from '../types';

export interface MegaMenuGroup {
  heading: string;
  links: { label: string; to: string }[];
}

export interface NavCategory {
  id: Department;
  label: string;
  to: string;
  badge?: string;
  groups: MegaMenuGroup[];
}

export const NAV_CATEGORIES: NavCategory[] = [
  {
    id: 'men',
    label: 'Men',
    to: '/men',
    groups: [
      {
        heading: 'Topwear',
        links: [
          { label: 'Casual Shirts', to: '/men?sub=Shirts' },
          { label: 'T-Shirts', to: '/men?sub=T-Shirts' },
          { label: 'Jackets', to: '/men?sub=Jackets' },
        ],
      },
      {
        heading: 'Outerwear & Formal',
        links: [
          { label: 'Blazers & Suits', to: '/men?sub=Blazers' },
          { label: 'Utility & Moto Jackets', to: '/men?sub=Jackets' },
        ],
      },
      {
        heading: 'Bottomwear & Shoes',
        links: [
          { label: 'Jeans & Chinos', to: '/men?sub=Trousers' },
          { label: 'Sneakers & Loafers', to: '/men?sub=Footwear' },
        ],
      },
    ],
  },
  {
    id: 'women',
    label: 'Women',
    to: '/women',
    groups: [
      {
        heading: 'Western Wear',
        links: [
          { label: 'Dresses', to: '/women?sub=Dresses' },
          { label: 'Tops & Shirts', to: '/women?sub=Tops' },
          { label: 'Blazers & Co-ords', to: '/women?sub=Co-ords' },
          { label: 'Trousers & Jeans', to: '/women?sub=Trousers' },
        ],
      },
      {
        heading: 'Indian & Fusion',
        links: [
          { label: 'Kurtas & Sets', to: '/women?sub=Kurtas' },
          { label: 'Sarees', to: '/women?sub=Sarees' },
          { label: 'Ethnic Dresses', to: '/women?sub=Dresses' },
        ],
      },
      {
        heading: 'Footwear & More',
        links: [
          { label: 'Heels & Flats', to: '/women?sub=Footwear' },
          { label: 'New Arrivals', to: '/women?sort=newest' },
        ],
      },
    ],
  },
  {
    id: 'kids',
    label: 'Kids',
    to: '/kids',
    groups: [
      {
        heading: 'Boys',
        links: [
          { label: 'T-Shirts & Shirts', to: '/kids?sub=Boys+Wear' },
          { label: 'Jackets & Denim', to: '/kids?sub=Outerwear' },
          { label: 'Festive Kurtas', to: '/kids?sub=Ethnic+Wear' },
        ],
      },
      {
        heading: 'Girls',
        links: [
          { label: 'Dresses & Frocks', to: '/kids?sub=Girls+Wear' },
          { label: 'Ethnic Sets', to: '/kids?sub=Ethnic+Wear' },
          { label: 'Party Wear', to: '/kids?sub=Girls+Wear' },
        ],
      },
    ],
  },
  {
    id: 'beauty',
    label: 'Beauty',
    to: '/beauty',
    badge: 'NEW',
    groups: [
      {
        heading: 'Skincare',
        links: [
          { label: 'Serums & Essences', to: '/beauty?sub=Skincare' },
          { label: 'Moisturisers', to: '/beauty?sub=Skincare' },
        ],
      },
      {
        heading: 'Makeup & Fragrance',
        links: [
          { label: 'Lipsticks', to: '/beauty?sub=Makeup' },
          { label: 'Eau De Parfum', to: '/beauty?sub=Fragrance' },
        ],
      },
    ],
  },
  {
    id: 'accessories',
    label: 'Accessories',
    to: '/accessories',
    groups: [
      {
        heading: 'Fashion Essentials',
        links: [
          { label: 'Handbags & Totes', to: '/accessories?sub=Bags' },
          { label: 'Watches', to: '/accessories?sub=Watches' },
          { label: 'Sunglasses', to: '/accessories?sub=Sunglasses' },
          { label: 'Fine Jewellery', to: '/accessories?sub=Jewellery' },
        ],
      },
    ],
  },
];

export const TRENDING_SEARCHES = [
  'Linen Shirt',
  'Silk Saree',
  'Kurta Set',
  'Leather Tote',
  'Blazer',
  'Eau De Parfum',
  'Kids Dress',
  'Rose Gold Watch',
];
