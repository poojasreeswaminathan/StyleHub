import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { UIProvider } from './context/UIContext';
import { CatalogProvider } from './context/CatalogContext';
import { CartProvider } from './context/CartContext';
import { WishlistProvider } from './context/WishlistContext';
import { AuthProvider } from './context/AuthContext';
import { AdminAuthProvider } from './context/AdminAuthContext';
import { OrdersProvider } from './context/OrdersContext';
import { Layout } from './components/layout/Layout';
import { HomePage } from './pages/Home/HomePage';
import { CategoryPage } from './pages/Category/CategoryPage';
import { ProductDetailPage } from './pages/ProductDetail/ProductDetailPage';
import { WishlistPage } from './pages/Wishlist/WishlistPage';
import { BagPage } from './pages/Bag/BagPage';
import { CheckoutPage } from './pages/Checkout/CheckoutPage';
import { AuthPage } from './pages/Auth/AuthPage';
import { ProfilePage } from './pages/Profile/ProfilePage';
import { AdminDashboardPage } from './pages/Admin/AdminDashboardPage';
import { AboutPage } from './pages/About/AboutPage';
import { CustomizePage } from './pages/Customize/CustomizePage';
import { NotFoundPage } from './pages/NotFound/NotFoundPage';


export const App: React.FC = () => {

  return (
    <BrowserRouter>
      <UIProvider>
        <CatalogProvider>
          <AuthProvider>
            <AdminAuthProvider>
              <OrdersProvider>
              <WishlistProvider>
                <CartProvider>
                  <Layout>
                    <Routes>
                      <Route path="/" element={<HomePage />} />
                      <Route path="/shop" element={<CategoryPage />} />
                      <Route path="/men" element={<CategoryPage department="men" />} />
                      <Route path="/women" element={<CategoryPage department="women" />} />
                      <Route path="/kids" element={<CategoryPage department="kids" />} />
                      <Route path="/beauty" element={<CategoryPage department="beauty" />} />
                      <Route path="/accessories" element={<CategoryPage department="accessories" />} />
                      <Route path="/search" element={<CategoryPage isSearchMode />} />
                      <Route path="/product/:slug" element={<ProductDetailPage />} />
                      <Route path="/wishlist" element={<WishlistPage />} />
                      <Route path="/bag" element={<BagPage />} />
                      <Route path="/checkout" element={<CheckoutPage />} />
                      <Route path="/login" element={<AuthPage mode="login" />} />
                      <Route path="/signup" element={<AuthPage mode="signup" />} />
                      <Route path="/profile" element={<ProfilePage />} />
                      <Route path="/admin" element={<AdminDashboardPage />} />
                      <Route path="/admin/custom-tshirts" element={<AdminDashboardPage initialTab="custom-tshirts" />} />
                      <Route path="/admin/customer-designs" element={<AdminDashboardPage initialTab="customer-designs" />} />
                      <Route path="/admin/orders" element={<AdminDashboardPage initialTab="orders" />} />
                      <Route path="/admin/order-management" element={<AdminDashboardPage initialTab="order-management" />} />
                      <Route path="/admin/stock-management" element={<AdminDashboardPage initialTab="stock-management" />} />
                      <Route path="/admin/pos" element={<AdminDashboardPage initialTab="pos" />} />
                      <Route path="/admin/billing-history" element={<AdminDashboardPage initialTab="billing-history" />} />
                      <Route path="/about" element={<AboutPage />} />
                      <Route path="/customize" element={<CustomizePage />} />
                      <Route path="*" element={<NotFoundPage />} />
                    </Routes>
                  </Layout>
                </CartProvider>
              </WishlistProvider>
            </OrdersProvider>
            </AdminAuthProvider>
          </AuthProvider>
        </CatalogProvider>
      </UIProvider>
    </BrowserRouter>
  );
};

export default App;
