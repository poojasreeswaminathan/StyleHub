import React, { createContext, useCallback, useContext } from 'react';
import { Address, User } from '../types';
import { useLocalStorage } from '../hooks/useLocalStorage';

interface AuthContextValue {
  user: User | null;
  isAuthenticated: boolean;
  addresses: Address[];
  login: (email: string, name?: string) => void;
  signup: (name: string, email: string, phone: string) => void;
  logout: () => void;
  updateProfile: (updates: Partial<Pick<User, 'name' | 'phone' | 'gender'>>) => void;
  addAddress: (address: Omit<Address, 'id'>) => Address;
  updateAddress: (id: string, updates: Partial<Address>) => void;
  deleteAddress: (id: string) => void;
  setDefaultAddress: (id: string) => void;
}

const DEFAULT_ADDRESSES: Address[] = [
  {
    id: 'addr-1',
    fullName: 'Aarav Sharma',
    mobile: '9820411234',
    pincode: '400050',
    city: 'Mumbai',
    state: 'Maharashtra',
    addressLine: '402, Sea Breeze Residency, 16th Road',
    locality: 'Bandra West',
    type: 'Home',
    isDefault: true,
  },
  {
    id: 'addr-2',
    fullName: 'Aarav Sharma',
    mobile: '9820411234',
    pincode: '560038',
    city: 'Bengaluru',
    state: 'Karnataka',
    addressLine: 'WeWork Galaxy, 43 Residency Road',
    locality: 'Indiranagar',
    type: 'Work',
    isDefault: false,
  },
];

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useLocalStorage<User | null>('stylehub_demo_user_v1', {
    id: 'usr-demo-1',
    name: 'Aarav Sharma',
    email: 'aarav.demo@stylehub.in',
    phone: '9820411234',
    memberSince: 'March 2024',
    gender: 'Men',
  });

  const [addresses, setAddresses] = useLocalStorage<Address[]>(
    'stylehub_addresses_v1',
    DEFAULT_ADDRESSES
  );

  const login = useCallback(
    (email: string, name?: string) => {
      const inferredName =
        name?.trim() ||
        email
          .split('@')[0]
          .replace(/[._-]+/g, ' ')
          .replace(/\b\w/g, (c) => c.toUpperCase());
      setUser({
        id: `usr-${Date.now()}`,
        name: inferredName,
        email: email.trim(),
        phone: '9820411234',
        memberSince: new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
      });
    },
    [setUser]
  );

  const signup = useCallback(
    (name: string, email: string, phone: string) => {
      setUser({
        id: `usr-${Date.now()}`,
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        memberSince: new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
      });
    },
    [setUser]
  );

  const logout = useCallback(() => setUser(null), [setUser]);

  const updateProfile = useCallback(
    (updates: Partial<Pick<User, 'name' | 'phone' | 'gender'>>) => {
      setUser((prev) => (prev ? { ...prev, ...updates } : prev));
    },
    [setUser]
  );

  const addAddress = useCallback(
    (address: Omit<Address, 'id'>): Address => {
      const newAddr: Address = {
        ...address,
        id: `addr-${Date.now()}`,
      };
      setAddresses((prev) => {
        if (newAddr.isDefault || prev.length === 0) {
          return [...prev.map((a) => ({ ...a, isDefault: false })), { ...newAddr, isDefault: true }];
        }
        return [...prev, newAddr];
      });
      return newAddr;
    },
    [setAddresses]
  );

  const updateAddress = useCallback(
    (id: string, updates: Partial<Address>) => {
      setAddresses((prev) => prev.map((a) => (a.id === id ? { ...a, ...updates } : a)));
    },
    [setAddresses]
  );

  const deleteAddress = useCallback(
    (id: string) => {
      setAddresses((prev) => prev.filter((a) => a.id !== id));
    },
    [setAddresses]
  );

  const setDefaultAddress = useCallback(
    (id: string) => {
      setAddresses((prev) => prev.map((a) => ({ ...a, isDefault: a.id === id })));
    },
    [setAddresses]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        addresses,
        login,
        signup,
        logout,
        updateProfile,
        addAddress,
        updateAddress,
        deleteAddress,
        setDefaultAddress,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextValue => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
