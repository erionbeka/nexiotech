# Nexio Tech — product and launch readiness audit

Audit baseline: `main` at `de1b3ba275d33b556b4940eac5ad6347d139cf9c` plus this feature branch's changes (10 December 2026).

This is a code-level review. It is not a production deployment, legal certification, payment certification or supplier-data verification.

## Implemented in the feature branch

- Side-by-side comparison for up to three products, including current catalogue specifications and availability.
- Product technical specifications stored as validated JSON key/value data; no specifications are fabricated.
- Explicit availability states: unconfirmed, in stock, out of stock and available to order.
- Optional per-product warranty and delivery text, editable by admins and displayed only when entered.
- Storefront filters for brand, availability and price range; sorting by featured, price, newest and discount.
- Product catalogue pagination in the admin workspace.
- Admin activity history for product create/update/delete and quote status/internal-note changes.
- Internal staff-only notes on quote requests, plus new, contacted, confirmed, processing, shipped, completed and cancelled workflow states.
- Clean product and category URLs, route-specific page titles/descriptions/canonical metadata, Product structured data, dynamic sitemap and robots.txt.
- Albanian/English comparison and catalogue UI.
- Existing quote-request flow, searchable/paginated inbox, image upload validation, SQLite persistence, Docker Compose volumes, health checks, backup scripts and CI browser journey remain in place.

## Already implemented before this branch — do not rebuild

- Albanian-first and English storefront, search and category navigation.
- Product details, related products, cart and browser-persisted wishlist.
- Product catalogue administration: create, edit, archive, restore and permanently delete.
- Quote request submission with customer details, product/quantity/price snapshots and stale-price protection.
- Admin quote inbox with pagination and status changes.
- Docker Compose packaging, persistent database/upload volumes, health checks and backup/restore scripts.
- Dependency audit, production build, container smoke checks and Playwright storefront/admin tests.

## Remaining work requiring real business choices or external services

### Commercial operations
- The current cart remains a quote/enquiry workflow, not paid checkout. No payment is collected, stock is not reserved, and no tax/shipping calculation or invoice is generated.
- Customer/staff email notifications require a chosen and configured transactional email provider.
- Customer accounts, saved server-side carts and customer order history are not implemented.
- The quote pipeline is an internal fulfilment workflow, not a separate accounting-grade order ledger.

### Customer trust and policy
- Confirm the public business email, phone, registered business details and customer-support hours before publishing them.
- Approve and publish delivery, warranty, returns/refunds, privacy and terms content. The app must not invent warranty periods, delivery prices, return windows or legal statements.
- Confirm the real delivery coverage, fulfilment process and warranty handling.
- Newsletter signup remains informational until a consent-aware email provider is configured.
- Genuine customer reviews require a verified-purchase/review process.

### Catalogue and operations
- Replace demonstration catalogue entries, imagery and indicative prices with supplier-verified products, specifications, availability and pricing before real sales.
- Product admin pagination currently operates on the loaded catalogue; move filtering/pagination server-side if the catalogue becomes large.
- Add staff roles/invitations if more than one person will administer the store.
- Add image optimization/size validation and monitor Core Web Vitals.
- Rehearse backup restoration on the intended Ubuntu/Proxmox host before launch.

## Launch sequence

1. Confirm supplier-backed catalogue data and the public business/contact details.
2. Approve customer policies and delivery/warranty terms.
3. Decide whether to remain quote-first or integrate a payment provider that supports the business in Kosovo.
4. If customer/staff notifications are required, select an email provider and configure production credentials securely.
5. Deploy behind HTTPS on the intended Ubuntu/Proxmox host, then run the full browser journey and restore test against that deployment.

## Deliberately not guessed or configured

No payment gateway, email provider, shipping integration, supplier inventory sync, legal wording, warranty promise, delivery price, production credential or deployment target has been invented or configured.
