import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Lock, Mail, Eye, EyeOff, ArrowLeft, Loader2, AlertCircle } from 'lucide-react';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { Button } from '../common/Button';
import './AdminLoginGate.css';

export const AdminLoginGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, isLoading, login } = useAdminAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (isLoading) {
    return (
      <div className="admin-gate-wrap">
        <div className="admin-gate-card admin-gate-loading">
          <Loader2 size={28} className="studio-spin" />
          <p>Verifying administrator session...</p>
        </div>
      </div>
    );
  }

  if (isAuthenticated) {
    return <>{children}</>;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Enter your administrator email and password.');
      return;
    }
    setSubmitting(true);
    const res = await login(email.trim(), password);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || 'Authentication failed.');
    }
  };

  return (
    <div className="admin-gate-wrap">
      <div className="admin-gate-card">
        <div className="admin-gate-badge">
          <ShieldCheck size={16} /> STYLEHUB Secure Admin Portal
        </div>
        <h1 className="admin-gate-title">Administrator Sign In</h1>
        <p className="admin-gate-subtitle">
          Restricted area for managing customizable T-shirt products, print zones, store catalog,
          and orders. Customer accounts cannot access this portal.
        </p>

        <form className="admin-gate-form" onSubmit={handleSubmit}>
          <label className="admin-gate-field">
            <span>Admin Email</span>
            <div className="admin-gate-input-wrap">
              <Mail size={16} />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@stylehub.in"
                autoComplete="username"
                required
              />
            </div>
          </label>

          <label className="admin-gate-field">
            <span>Admin Password</span>
            <div className="admin-gate-input-wrap">
              <Lock size={16} />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter admin password"
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                className="admin-gate-eye"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </label>

          {error && (
            <div className="admin-gate-error" role="alert">
              <AlertCircle size={15} />
              <span>{error}</span>
            </div>
          )}

          <Button type="submit" size="lg" disabled={submitting} style={{ width: '100%' }}>
            {submitting ? 'Verifying Credentials...' : 'Sign In to Admin Console'}
          </Button>
        </form>

        <div className="admin-gate-footer">
          <Link to="/" className="admin-gate-back">
            <ArrowLeft size={14} /> Return to Customer Storefront
          </Link>
        </div>
      </div>
    </div>
  );
};
