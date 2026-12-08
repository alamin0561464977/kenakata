# BazarMax

A Bangladesh-focused commerce foundation with a React storefront, Express API,
and MongoDB persistence. The storefront supports catalog search, persistent
cart/wishlist/comparison and theme preferences, customer registration and
login, cash-on-delivery checkout, order tracking, wallet activity, reviews,
and a protected admin studio. If the API is unavailable, the storefront shows
an explicit loading or error state rather than substituting sample products.

## Run locally

1. Install Node.js 20+ and MongoDB (transactions require a replica set, even a
   single-node local replica set).
2. Copy `backend/.env.example` to `backend/.env`; set a strong `JWT_SECRET`.
   Set `ADMIN_EMAIL` to the single verified Firebase account that receives the
   administrator role. If it is unset the API still starts, but admin access
   stays disabled. Backend environment values are loaded from that file.
   The frontend uses `frontend/.env` for `VITE_API_BASE_URL` (see
   `frontend/.env.example`); `/api` is the default. Add the Firebase web
   configuration values shown in that example, and enable Email/Password and
   Google providers in the Firebase console. Configure SendGrid's HTTPS API and
   a verified sender address for sign-up OTP delivery; password-based accounts
   are verified by a six-digit email code, not a Firebase verification link. The API also needs
   Firebase Admin credentials via Application Default Credentials or the
   `FIREBASE_SERVICE_ACCOUNT_JSON` environment variable. Set
   `FIREBASE_PROJECT_ID` when the deployment host does not expose a project ID
   through ADC; a service account JSON's `project_id` is used automatically.
3. Run `npm run install:all`, then `npm run dev`. The Vite storefront is at
   `http://localhost:5181`; the API listens on port 5202.
4. `npm run build:backend` validates the API entrypoints and
   `npm run build:frontend` creates the production storefront. `npm run build`
   runs both; `npm test` runs API utility tests.

## Architecture

- `frontend/src/`: React/Vite storefront, responsive CSS, Framer Motion, Recharts and
  Zustand persistence.
- Public privacy policy: `/privacy-policy`.
- `backend/src/models/`: strict Mongoose schemas with references for users, products,
  orders, product interest and wallet transactions.
- `backend/src/routes/`: product/catalog, customer auth/profile, order and admin
  operations. Admin routes require a verified bearer session for the configured
  `ADMIN_EMAIL`; customer routes require a bearer JWT.
- `backend/src/middleware/validate.js`: strict Zod request-body schemas.
- `backend/src/services/`: Cloudinary image pipeline, transactional delivery
  rewards and SendGrid email.

All server-side uploads pass through Cloudinary transformations
(`f_webp,q_auto`) before the resulting secure URL is saved. Configure and test
each payment provider's signed callback/verification adapter before enabling
live bKash, Nagad or Rocket payments; the checkout currently supports cash on
delivery and the server never marks a payment paid based on a client response.
The storefront uses URL-backed product detail pages with image-gallery zoom,
category-specific specifications, related-product recommendations, and
moderated text/photo reviews. The home page includes a three-slide promotional
carousel managed in the admin studio, a horizontally scrollable category
carousel with admin-managed images, titles and visibility, top-rated product
highlights, and a persistent product grid with search results shown directly
below the header. Cart contents persist separately for guests and signed-in
customers. Delivery charges are currently zero and are not added to order
totals. The admin studio provides catalog CRUD, category specification schema
management, stock/price/visibility controls, time-bounded flash sales, sales
analytics, order status and verified delivery OTP workflows. Product detail
views are aggregated for product-interest analytics.

The `/account` dashboard supports profile and avatar updates, contact changes
verified through one-time codes, and email-verified password resets. Configure
SendGrid API settings to send sign-up, contact verification and reset codes. Phone verification
requires Twilio credentials (`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and
`TWILIO_PHONE_NUMBER`); contact changes are not applied if message delivery
fails. Verification codes expire after ten minutes, have a resend cooldown,
and are limited to five attempts. Customers can review the delivery, returns,
privacy, and terms information from the global footer.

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
- Restrict the configured `ADMIN_EMAIL` to a dedicated, verified Firebase
  account and protect that mailbox with strong authentication.
- Add a shared rate-limit store, payment/fulfillment integrations, operational
  monitoring, and end-to-end tests before launch. Firebase Auth restores the
  signed-in user through its auth-state listener; the API JWT remains memory-only
  and is reissued when the page reloads.
# BazarMax
