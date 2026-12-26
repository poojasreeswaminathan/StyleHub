# STYLEHUB — Premium Fashion E-commerce Frontend

A Myntra-inspired, modern fashion e-commerce web application built with **React + TypeScript + Vite + Modular CSS**. Frontend-only demo using React Context and `localStorage` persistence.

## Run Locally

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
npm run preview
```

## Demo Notes
- Currency: INR (`₹`), Indian sizes, and 6-digit Indian pincode validation.
- Authentication (`Sign In / Sign Up`) and Checkout payment options are **demo flows only** with local client-side state.
- **Admin Dashboard** (`/admin`) mutates the live catalog and order states persisted in `localStorage`.

## Coupon Codes to Try in Bag
- `FIRST20` — 20% off (up to ₹1,000) above ₹1,499
- `STYLE500` — Flat ₹500 off above ₹2,999
- `FESTIVE15` — 15% off (up to ₹1,500) above ₹2,499
- `SHIPFREE` — Flat ₹199 off above ₹999
