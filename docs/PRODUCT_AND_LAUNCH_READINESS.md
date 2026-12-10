# Nexio Tech — product and launch readiness audit

Audit baseline: `main` at `de1b3ba275d33b556b4940eac5ad6347d139cf9c` (10 December 2026).

This is a code-level review of the repository, not a live production or legal certification.

## Already implemented — do not rebuild

- Albanian/English storefront, responsive layouts, search and category navigation.
- Product detail routes, descriptions, related products, cart and browser-persisted wishlist.
- Product catalogue administration: create, edit, archive, restore and permanently delete.
- Product image uploads with server-side file type checks.
- SQLite persistence for products, admins, sessions and quote requests.
- Quote request submission with customer details, product/quantity/price snapshots, stale-price protection, searchable admin inbox, status updates and pagination.
- Docker Compose deployment, persistent database/upload volumes, health checks and backup/restore scripts.
- CI build, dependency audit, container smoke checks and a Playwright storefront/admin journey.
- This branch adds a browser-persisted comparison tray for up to three products. It compares only published fields currently available to the storefront; it does not invent technical specifications.

## Remaining product gaps

### P1 — catalogue decision support
- Add structured technical attributes (for example CPU, RAM, storage, display, connectivity and dimensions) with category-specific fields.
- Add brand, price-range and availability filters, plus sort by price, newest and discount.
- Add a proper stock state model. The current numeric stock field is editable in admin, but zero currently does not distinguish out-of-stock from unknown/not-maintained inventory.
- Add warranty and delivery fields only after the business has confirmed the actual terms for each product or product class.

### P1 — commercial operations
- The current cart is a quote/order enquiry workflow, not checkout. It does not collect payment, reserve stock, calculate shipping/tax or issue invoices.
- Add transactional email notifications to customers and staff after selecting and configuring a real email provider.
- Define whether quote requests become orders manually or through an order-management workflow; add order records and fulfilment states only when that process is agreed.
- Customer accounts, saved server-side carts and order history are not implemented.

### P1 — customer trust and policy
- Publish real business contact details and a working contact page.
- Publish delivery, warranty, returns/refunds, privacy and terms pages after the business has approved the content.
- Add a clear business purchasing/contact path for volume quotes and institutional customers.
- Do not publish placeholder guarantees, invented warranty periods, delivery prices, return windows or legal statements.

### P2 — SEO and growth
- Add product-specific title/description metadata and canonical URLs.
- Add sitemap.xml, robots.txt and Product structured data using verified product data.
- Add image dimensions/alt-text quality checks and monitor Core Web Vitals.
- Newsletter signup is currently explanatory UI only; it needs a consent-aware provider integration before it can collect subscriptions.
- Add genuine customer reviews only after a verified review process exists.

### P2 — administration and operations
- Add pagination or server-side search to the product catalogue admin list before the catalogue grows substantially.
- Add audit history for price, stock, status and listing changes.
- Add role separation if more than one staff member will administer the store.
- Document and rehearse backup restoration on the eventual Ubuntu/Proxmox host before launch.

## Launch blockers / external decisions

1. Confirm supplier-backed catalogue data, images, prices and availability.
2. Confirm legal business identity, public contact channels and approved customer policies.
3. Decide whether the launch remains quote-first or requires online payment; if payment is needed, select a provider that supports the business and Kosovo.
4. Decide delivery coverage, pricing, fulfilment process and warranty handling.
5. Deploy behind HTTPS on the intended Ubuntu/Proxmox host, then run the browser journey against the deployed URL and verify backup restoration.

## Explicitly out of scope for this code-only pass

No payment provider, email provider, shipping integration, supplier inventory sync, legal text, warranty promise, production credentials or deployment target has been guessed or configured.
