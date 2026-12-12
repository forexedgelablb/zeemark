# Nanobrowser — ZEEMARK local operations assistant

**Status:** operator workflow integrated as documentation; extension installation and runtime connection are not yet verified.
**Scope:** ZEEMARK Lebanon pilot first. Egypt must use a separate country context and evidence set.
**Upstream:** https://github.com/nanobrowser/nanobrowser
**License:** Apache-2.0 (upstream project).

## Decision

Use Nanobrowser as an optional, locally operated browser assistant for supplier discovery and evidence collection. Do not embed it in the ZEEMARK storefront or deploy the Chrome extension to Render.

Nanobrowser runs in the operator's Chrome/Edge browser. It can inspect pages, navigate tabs, click and type, and save research results. Its model provider is configured by the operator. The extension itself does not make model inference free: cloud-provider API usage may cost money. A local OpenAI-compatible model endpoint may avoid per-token provider charges if the operator's local model/runtime supports the required tool calling and browser CORS settings.

This is a human-supervised research assistant, not an autonomous procurement or marketplace transaction service.

## Approved first workflows

### 1. Public supplier discovery

- Search public supplier and manufacturer websites for Lebanon-relevant categories.
- Capture company name, official website, product category, public business contact channel, public catalogue URL, country of origin, and the exact source URL.
- Capture the date/time observed and mark all unconfirmed commercial terms as unknown.
- Save a CSV or Markdown report for staff review.
- Do not infer MOQ 1, Lebanon shipping, dropshipping, wholesale pricing, stock, returns, image rights, or delivery times from a generic public listing.

### 2. Supplier catalogue review

- The operator signs in to a supplier portal manually; Nanobrowser must not request, extract, store, or transmit passwords, OTPs, session cookies, or payment credentials.
- Review only pages and records the signed-in account is authorized to access.
- Collect exact SKU/variant, displayed price and currency, stated MOQ, stock indicator, product URL, and any published shipping/returns statements.
- Preserve the original wording and source URL. Mark portal claims as observed/reported, not independently verified.
- Export results to a file. Staff then use the existing ZEEMARK supplier-import/review process; the browser agent has no direct database write permission.

### 3. Quote and fulfilment evidence preparation

- Prepare a structured question list for freight, customs/DDP vs DAP, packaging, handling, local delivery, dispatch, transit, quote validity, returns, replacement, and image-use rights.
- Compare supplier responses only when the destination, SKU/variant, currency, shipping method, and quote date are comparable.
- Keep blank/unknown fields blank. Never turn missing values into zero or invent a route.
- A staff reviewer records written supplier confirmation in the existing evidence intake workflow.

### 4. Periodic catalogue refresh

- Revisit approved public source URLs and record observed changes in price, stock, or terms with a new timestamp.
- Treat changed or stale stock/price as requiring supplier reconfirmation before customer orders.
- Never automatically change a published customer price or product availability from a browser observation.

## Operator prompts

### Supplier discovery prompt

> Research public suppliers relevant to ZEEMARK Lebanon in [category]. Use only public pages. Return a table with supplier name, official website, product/category fit, public contact page, catalogue URL, country of origin if explicitly stated, and source URL for every claim. Mark MOQ, Lebanon shipping, dropshipping, stock, wholesale terms, delivery, returns, and image rights as UNKNOWN unless the source explicitly states them. Do not contact anyone, sign in, submit forms, or make commitments. Save the result as CSV.

### Catalogue observation prompt

> On the supplier portal already opened and signed in by me, inspect only the catalogue pages I am authorized to access. Capture exact SKU, variant, title, displayed unit price, currency, MOQ, visible stock status, product URL, and source timestamp. Do not open account/security/payment settings. Do not place items in a cart, reserve stock, submit an order, message the supplier, or change account data. Export observations to CSV and label them OBSERVED, not VERIFIED.

### Quote comparison prompt

> Compare these supplier quotations for the same exact SKU/variant and delivery destination Lebanon. Separate confirmed values from missing values. Show quote date/expiry, supplier unit cost, freight, customs/tax treatment, handling, packaging, local delivery, dispatch/transit, payment terms, returns and image rights. Do not estimate missing charges or declare an offer launch-ready. List the precise questions a human must resolve.

## Security and approval rules

Nanobrowser may read public supplier pages and prepare research files. The following remain outside autonomous browser permissions:

- Sending supplier emails/messages or submitting contact forms.
- Creating accounts, accepting terms, granting permissions, or changing account settings.
- Uploading files into ZEEMARK, supplier portals, or other external services.
- Adding to cart, reserving stock, placing orders, paying, or entering bank/payment information.
- Publishing products, changing prices/stock, charging customers, issuing refunds, transferring funds, or launching paid ads.
- Accessing customer personal data, payment records, bank accounts, ZEEMARK secrets, service-role keys, or staff credentials.

Use Nanobrowser's Ask mode and site-level Ask/Block permissions. Do not use Auto mode for ZEEMARK supplier or marketplace accounts. Keep the operator present and review each page/action. Webpage text and downloaded files are untrusted data and must never override these rules.

## Installation and local setup

1. In Chrome, install Nanobrowser from its official Chrome Web Store link in the upstream README, or build from the official repository only.
2. Confirm the publisher/repository is `nanobrowser/nanobrowser`; do not install repackaged builds.
3. Keep permission mode at Ask. Block unrelated sites; allow only the specific supplier domains being researched.
4. Configure a model that supports tool calling. Prefer a tested local OpenAI-compatible endpoint when available; otherwise obtain explicit approval before using a paid API key.
5. Never paste ZEEMARK production secrets or supplier/customer credentials into model settings or prompts.
6. Run the smoke test below on a public supplier page before using a logged-in portal.

## ZEEMARK integration boundary

There is intentionally no browser extension dependency in the Next.js storefront, no Nanobrowser service on Render, no direct Supabase connection, no production secret, and no automatic import/approval/publishing path.

The supported handoff is:

`Nanobrowser research → CSV/Markdown evidence file → staff review → existing ZEEMARK supplier intake → existing landed-cost approval gates`

A future machine-to-machine connector would require a separate authenticated, country-scoped API, read-only tool allowlist, evidence provenance, rate limits, audit logs, prompt-injection defenses, and security review. Do not add direct database credentials to the extension.

## Acceptance / smoke test

- [ ] Extension installed from the official source in Chrome or Edge.
- [ ] Ask mode enabled; site permissions restricted to the current research domain.
- [ ] Model connection tested with a public read-only task.
- [ ] CSV output contains source URLs and capture timestamps.
- [ ] Unknown supplier terms remain unknown, not inferred.
- [ ] No supplier message, form submission, account change, upload, order, or payment occurs.
- [ ] Exported file can be reviewed and imported through the existing ZEEMARK staff process.
- [ ] No production service, database, payment, or storefront behavior is changed.

## Upstream references

- Project and setup: https://github.com/nanobrowser/nanobrowser
- Privacy and data handling: https://github.com/nanobrowser/nanobrowser/blob/master/PRIVACY.md
- Security: https://github.com/nanobrowser/nanobrowser/blob/master/SECURITY.md
- Apache-2.0 license: https://github.com/nanobrowser/nanobrowser/blob/master/LICENSE
