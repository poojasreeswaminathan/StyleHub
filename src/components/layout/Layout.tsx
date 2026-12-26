import React from 'react';
import { AnnouncementBar } from './AnnouncementBar';
import { Header } from './Header';
import { Footer } from './Footer';
import { ToastContainer } from '../common/ToastContainer';

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <div className="app-shell">
      <AnnouncementBar />
      <Header />
      <main className="main-content">{children}</main>
      <Footer />
      <ToastContainer />
    </div>
  );
};
