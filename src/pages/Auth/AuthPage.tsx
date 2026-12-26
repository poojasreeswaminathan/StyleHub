import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldAlert, ArrowRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useUI } from '../../context/UIContext';
import { isValidEmail, isValidIndianMobile } from '../../utils/validators';
import { Button } from '../../components/common/Button';
import './AuthPage.css';

export const AuthPage: React.FC<{ mode: 'login' | 'signup' }> = ({ mode }) => {
  const isSignup = mode === 'signup';
  const navigate = useNavigate();
  const { login, signup } = useAuth();
  const { showToast } = useUI();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};

    if (isSignup && name.trim().length < 2) next.name = 'Please enter your full name.';
    if (!isValidEmail(email)) next.email = 'Please enter a valid email address.';
    if (isSignup && !isValidIndianMobile(phone))
      next.phone = 'Enter a valid 10-digit Indian mobile number.';
    if (password.length < 6) next.password = 'Password must be at least 6 characters.';

    setErrors(next);
    if (Object.keys(next).length > 0) return;

    if (isSignup) {
      signup(name, email, phone);
      showToast(`Welcome to STYLEHUB, ${name.trim()}! (Demo Account)`, 'success');
    } else {
      login(email);
      showToast('Signed in successfully (Demo Mode)', 'success');
    }
    navigate('/profile');
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <Link to="/" className="auth-brand">
          <span className="brand-logo-mark" style={{ width: 28, height: 28, fontSize: '0.9rem' }}>
            S
          </span>
          <span>
            STYLEHUB<span className="brand-logo-dot">.</span>
          </span>
        </Link>

        <div style={{ marginBottom: '1rem' }}>
          <span className="demo-pill">
            <ShieldAlert size={12} /> Demo Authentication (Local Only)
          </span>
        </div>

        <h1 className="auth-title">{isSignup ? 'Create your account' : 'Welcome back'}</h1>
        <p className="auth-subtitle">
          {isSignup
            ? 'Unlock FIRST20 off your first order & faster demo checkout.'
            : 'Sign in with any valid email & 6+ char password to explore the demo.'}
        </p>

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          {isSignup && (
            <div className="form-field">
              <label className="form-label">Full Name</label>
              <input
                className={`form-input ${errors.name ? 'is-error' : ''}`}
                placeholder="Priya Nair"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              {errors.name && <span className="form-error">{errors.name}</span>}
            </div>
          )}

          <div className="form-field">
            <label className="form-label">Email Address</label>
            <input
              type="email"
              className={`form-input ${errors.email ? 'is-error' : ''}`}
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            {errors.email && <span className="form-error">{errors.email}</span>}
          </div>

          {isSignup && (
            <div className="form-field">
              <label className="form-label">Indian Mobile Number</label>
              <input
                inputMode="numeric"
                maxLength={10}
                className={`form-input ${errors.phone ? 'is-error' : ''}`}
                placeholder="9820411234"
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
              />
              {errors.phone && <span className="form-error">{errors.phone}</span>}
            </div>
          )}

          <div className="form-field">
            <label className="form-label">Password</label>
            <input
              type="password"
              className={`form-input ${errors.password ? 'is-error' : ''}`}
              placeholder="Minimum 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {errors.password && <span className="form-error">{errors.password}</span>}
          </div>

          <Button type="submit" size="lg" fullWidth rightIcon={<ArrowRight size={16} />}>
            {isSignup ? 'Create Demo Account' : 'Sign In'}
          </Button>
        </form>

        <div className="auth-footer">
          {isSignup ? (
            <>
              Already have an account? <Link to="/login">Sign In</Link>
            </>
          ) : (
            <>
              New to STYLEHUB? <Link to="/signup">Create Account</Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
