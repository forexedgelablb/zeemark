# ZEEMARK-LB payment provider onboarding

Status: planning and due diligence only. No merchant account, payment integration, or live collection is active.

## Decision

Include **Whish Money / Whish Pay** as a priority local payment-provider candidate for ZEEMARK-LB. The founder reports having a personal Whish account and believes a business account can be opened using M.E.M. SARL documents. The personal wallet is not to be used as the collection account for ZEEMARK business sales.

Apply for a Whish merchant/business facility in the legal name of M.E.M. SARL only after its company documents and signing authority are confirmed. Request the merchant website/API product (Whish Pay), not merely a personal wallet.

## Whish onboarding questions — obtain written answers

1. Can M.E.M. SARL open a Whish Business / merchant account using its Lebanese company documents?
2. What exact documents are required: current Commercial Register extract, articles, company stamp/resolution, tax/VAT documents, beneficial-owner and manager/signatory IDs, proof of address, bank-account certificate, and any other KYC?
3. Can the merchant accept Whish wallet payments from customers?
4. Can it accept Visa card payments directly through the same merchant facility, or is a separate acquiring partner required?
5. Is Whish Pay available for a custom Next.js website through API/hosted checkout, and are sandbox credentials, integration documentation, webhooks and test transactions provided?
6. Is ZEEMARK's marketplace model permitted: ZEEMARK checkout collects the customer's payment and later pays a third-party supplier? Are sub-merchants, split settlements or additional underwriting required?
7. Where do collected funds settle: the M.E.M. SARL merchant Whish wallet, a merchant balance, or directly to M.E.M. SARL's corporate bank account?
8. If funds first reach a Whish wallet, can a corporate merchant wallet withdraw/transfer to the M.E.M. SARL bank account? What are limits, fees, currencies and settlement timing?
9. What are the merchant transaction fees for Whish wallet, Visa/local cards and Visa/international cards? Ask for fixed fees, minimums, monthly charges, setup fees, refunds and chargebacks.
10. What are the refund, reversal, dispute and chargeback procedures?
11. What are the daily/monthly transaction and withdrawal limits, rolling reserves or risk holds?
12. What are the support contacts and escalation times for failed transactions and settlement discrepancies?

## Other Lebanon payment candidates

- **MontyPay** — request a written merchant quote and confirmation of supported Whish wallet/card options, marketplace underwriting, settlement destination and fees.
- **NetCommerce** — request current Lebanon merchant eligibility, card brands, currencies, settlement timing and marketplace approval.
- **areeba** — request merchant acquiring and gateway details, supported cards, settlement account rules and fees.
- **Cash on delivery (COD)** — keep as a separate collection method, subject to a signed courier agreement that covers remittance timing, returns, failed delivery and reconciliation.
- **Bank transfer** — optional manual payment route only after company banking and invoice/receipt controls are confirmed.

These are candidates, not confirmed providers or active integrations. Compare providers using the same written questions; do not assume published consumer wallet fees equal merchant acceptance fees.

## ZEEMARK technical integration requirements

After written merchant approval and credentials are issued:

- Use provider-hosted checkout or tokenized payment components; ZEEMARK must not store card PAN/CVV.
- Keep provider secrets server-side only, in deployment secrets—not source code, client bundles or database rows.
- Verify webhook signatures server-side and use idempotency to prevent duplicate payment/order events.
- Store provider transaction IDs, order IDs, amount, currency, status, timestamps and settlement references in private payment records.
- Do not mark an order paid based only on the browser return URL; rely on verified server-side provider confirmation.
- Reconcile provider settlement reports against bank credits before marking funds as cleared.
- Process refunds only through the approved provider workflow and require authorized human approval.
- Do not release supplier payments until customer funds are cleared, supplier terms are signed, supplier acceptance is recorded and a human approves the payout.
- Test success, decline, timeout, duplicate webhook, partial refund, full refund, chargeback/dispute and settlement mismatch cases in sandbox before live use.

## Launch gates

- [ ] M.E.M. SARL legal documents and authorized signatory verified.
- [ ] Whish Business merchant onboarding requirements received.
- [ ] Merchant account approved in the exact legal entity name.
- [ ] Whish wallet and Visa acceptance scope confirmed in writing.
- [ ] Marketplace / third-party supplier collection model approved in writing.
- [ ] Settlement route to corporate bank account and withdrawal limits confirmed.
- [ ] Merchant fee schedule and refund/chargeback terms received.
- [ ] API documentation, sandbox and webhook credentials received.
- [ ] ZEEMARK integration implemented and security-reviewed.
- [ ] End-to-end sandbox tests and bank reconciliation passed.
- [ ] Lebanese counsel/accountant and licensed provider confirm the live funds flow is permitted.

## Current status

No Whish Business account has been opened, no Whish Pay merchant approval has been obtained, no API credentials have been issued, and no customer funds are being collected. The founder's personal Whish account remains separate and must not be treated as ZEEMARK's business merchant facility.
