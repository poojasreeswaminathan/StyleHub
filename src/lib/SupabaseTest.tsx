
import { useEffect } from 'react';
import { supabase } from './supabase';

export default function SupabaseTest() {
  useEffect(() => {
    async function checkConnection() {
      const { data, error } = await supabase
        .from('product')
        .select('*');

      if (error) {
        console.error('Supabase Error:', error.message);
      } else {
        console.log('Supabase Connected Successfully!');
        console.log('Products:', data);
      }
    }

    checkConnection();
  }, []);

  return <h2>Supabase Connection Test</h2>;
}
