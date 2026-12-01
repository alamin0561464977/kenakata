# Kenakata BD

A Bangladesh-focused commerce foundation with a React storefront, Express API,
and MongoDB persistence. The storefront supports catalog search, persistent
cart/wishlist/comparison and theme preferences, customer registration and
login, cash-on-delivery checkout, order tracking, wallet activity, reviews,
and a protected admin studio. When the API is unavailable the storefront uses
the bundled sample catalog; account, order, wallet, and admin data are never
replaced with fabricated live values.

## Run locally

1. Install Node.js 20+ and MongoDB (transactions require a replica set, even a
   single-node local replica set).
2. Copy `backend/.env.example` to `backend/.env`; set a strong `JWT_SECRET`
   and `ADMIN_API_KEY`. Backend environment values are loaded from that file.
   The frontend uses `frontend/.env` for `VITE_API_BASE_URL` (see
   `frontend/.env.example`); `/api` is the default.
3. Run `npm run install:all`, then `npm run dev`. The Vite storefront is at
   `http://localhost:5181`; the API listens on port 5202.
4. `npm run build:backend` validates the API entrypoints and
   `npm run build:frontend` creates the production storefront. `npm run build`
   runs both; `npm test` runs API utility tests.

## Architecture

- `frontend/src/`: React/Vite storefront, responsive CSS, Framer Motion, Recharts and
  Zustand persistence.
- `backend/src/models/`: strict Mongoose schemas with references for users, products,
  orders, product interest and wallet transactions.
- `backend/src/routes/`: product/catalog, customer auth/profile, order and admin
  operations. Admin routes require `x-admin-key`; customer routes require a
  bearer JWT.
- `backend/src/middleware/validate.js`: strict Zod request-body schemas.
- `backend/src/services/`: Cloudinary image pipeline, transactional delivery
  rewards and SMTP mail.

All server-side uploads pass through Cloudinary transformations
(`f_webp,q_auto`) before the resulting secure URL is saved. Configure and test
each payment provider's signed callback/verification adapter before enabling
live bKash, Nagad or Rocket payments; the checkout currently supports cash on
delivery and the server never marks a payment paid based on a client response.
The admin studio provides catalog CRUD, stock/price/visibility controls,
time-bounded flash sales, sales analytics, order status and verified delivery
OTP workflows. Product detail views are aggregated for product-interest
analytics.

Delivery cashback is issued once, only after an authorized OTP verification,
inside a MongoDB transaction. The configured tiers are order totals of ৳100–৳500
(maximum ৳1,000), ৳501–৳1,000 (maximum ৳2,000), and ৳1,001–৳10,000 (maximum
৳10,000). Amounts outside those ranges receive no reward.

## Production launch checklist

- The order API currently accepts cash-on-delivery only; bKash, Nagad, Rocket,
  and wallet payments are deliberately rejected until signed provider
  initiation/callback verification and wallet debit flows are implemented.
- Configure MongoDB as a replica set for atomic stock reservations and delivery
  rewards. For multi-instance deployment, replace the default in-memory rate
  limit store with a shared store such as Redis.
- Put admin access behind an authenticated admin application/session and
  network controls; the `x-admin-key` mechanism is a protected bootstrap, not
  a substitute for individual administrator identities and permissions.
- Add a shared rate-limit store, payment/fulfillment integrations, operational
  monitoring, and end-to-end tests before launch. The customer JWT is held for
  the current browser session and is not persisted to local storage.
# kenakata
