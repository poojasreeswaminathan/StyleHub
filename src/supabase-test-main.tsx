import React from 'react';
import { createRoot } from 'react-dom/client';
import SupabaseTest from './lib/SupabaseTest';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <SupabaseTest />
  </React.StrictMode>
);