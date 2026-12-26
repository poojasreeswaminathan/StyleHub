
import { supabase } from './supabase';
import { INITIAL_PRODUCTS } from '../data/products';

export async function uploadProducts() {
  const products = INITIAL_PRODUCTS.map((item) => ({
    name: item.name,
    description: item.description,
    price: item.price,
    category: item.department,
    image_url: item.images[0],
    stock: item.stockCount,
  }));

  const { data, error } = await supabase
    .from('product')
    .insert(products)
    .select();

  if (error) {
    console.error('Upload Error:', error.message);
    return;
  }

  console.log('Products uploaded successfully!', data);
}
