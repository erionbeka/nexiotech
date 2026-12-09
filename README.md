# Nexio Tech

Albanian-first, English-second technology storefront concept for customers in Kosovo.

## Current foundation

- Vite-powered frontend with modular catalogue, translations, application logic and styles.
- Responsive storefront with category navigation, search, product cards and product details.
- SQ / EN language switching.
- Browser-persisted demo cart and wishlist.
- SQLite-backed shared product catalogue, secure admin sessions and local product image uploads.
- Clear prototype messaging where ordering, stock and availability are not connected.
- No customer accounts, payment collection or real order submission yet.

## Run locally

```bash
npm install
cp .env.example .env
# Set SESSION_SECRET in .env, then create the first admin account:
npm run admin:create
npm run dev:all
```

The frontend runs on Vite and the API runs on port 4174. The development server proxies API and image requests to the backend.

Create a production build with `npm run build`, then preview it with `npm run preview`.

## Catalogue note

Products, imagery, prices, discounts and availability are illustrative placeholders. Verify supplier data before presenting the store as live or accepting orders.

## Next milestones

1. Confirm business identity, contact details, delivery and return policies.
2. Build a supplier-backed catalogue with verified specifications, variants, stock and prices.
3. Add order management, customer accounts and secure checkout/payment integrations.
4. Implement customer accounts and secure checkout/payment integrations.
5. Add transactional email, delivery workflow, analytics, privacy and legal pages.
6. Add automated functional, accessibility, responsive and visual regression coverage after core workflows exist.

## Structure

- `index.html` — application entry document
- `src/main.js` — storefront rendering, state and interactions
- `src/catalog.js` — category and product data
- `src/copy.js` — Albanian and English interface copy
- `src/styles.css` — responsive design system
