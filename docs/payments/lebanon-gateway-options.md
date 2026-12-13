# ZEEMARK Lebanon — payment gateway options and economics

Last checked: 13 December 2026. Public schedules are benchmarks only; obtain a written merchant quote and marketplace approval before integration.

## Launch requirement

ZEEMARK's intended checkout is **online prepayment on ZEEMARK**, using a licensed provider. COD is not the planned primary payment method. The provider must confirm that the proposed marketplace model is permitted, including whether ZEEMARK can collect as merchant of record and pay approved suppliers after an order, or whether each supplier must be onboarded as a separate merchant/sub-merchant.

Do not treat an ordinary merchant wallet as escrow, a split-settlement facility or authorization to collect funds for third-party sellers.

## Whish Money / Whish Pay

Official public information:
- Whish says legally registered companies can apply for a corporate account through the app by selecting Corporate and submitting company legal documents, KYC information and valid identification. Its FAQ states approval typically takes 3–5 business days after complete documents and lists a corporate wallet balance limit of USD 30,000.
- Whish Pay is described as a gateway for merchants to accept Whish-wallet payments through a website or app.
- Whish also describes payment links: the payer can pay by card and funds go directly to the merchant's Whish wallet.
- The public fee schedule lists 3% for payment links and 3% for international-card wallet top-ups. It does **not** publish a clear merchant transaction fee for the Whish Pay website gateway itself.
- The public material does not establish whether Whish Pay supports direct Visa/Mastercard checkout, marketplace merchant-of-record use, sub-merchants, split settlements, supplier payouts, or the required refund/webhook flow. These are open questions.

Official sources:
- Corporate and Whish Pay FAQ: https://www.whish.money/faq-new
- Whish Pay / wallet description: https://www.whish.money/whish-app
- Fees and commissions: https://www.whish.money/app/fees-commissions
- Whish contact: https://www.whish.money/about-us

**Action:** ZEEMARK sent an information request to info@whish.money on 13 December 2026 asking about corporate onboarding, gateway/API, card acceptance, exact fees, settlement timing, marketplace eligibility, supplier payout structure and refunds. No reply is verified yet.

## MontyPay / Monty Finance

Monty Finance's official Payment Gateway Key Facts Statement, version 1.0 dated 21 October 2026, lists:
- Initial setup: USD 150 per domain.
- Monthly maintenance: USD 35 per domain.
- Local cards: 2% of transaction amount.
- International cards: 3.5%.
- Supported digital wallets: 1.5%.
- Processing fee: USD 0.30 per transaction.
- Settlement currencies: USD and LBP.
- Settlement cycle: transaction date + 2 days, depending on settlement account.
- Supported digital-wallet payout frequency: weekly.
- API and plugin integration options; daily reporting and reconciliation; demo/testing environment may be available on request.
- Whish Money is the listed supported wallet in Lebanon.
- The KFS says the provider may delay/withhold settlements in risk or compliance cases and the merchant is responsible for chargebacks, disputes, refunds and related costs.

Official source: https://mymonty.com.lb/kfs/Payment-Gateway-KFS.pdf

### Fixed-cost impact (illustrative)

If the USD 150 setup fee is amortised over 12 months, the monthly fixed cost is USD 47.50 (USD 35 monthly + USD 12.50 amortised setup), before percentage and per-transaction charges:
- 10 orders/month: USD 4.75 fixed cost per order, plus USD 0.30 and the applicable percentage.
- 100 orders/month: USD 0.475 fixed cost per order, plus USD 0.30 and the applicable percentage.

The 12-month amortisation is an illustration, not a provider contract term. These fixed charges make MontyPay a costly default for a very low-volume pilot unless it provides a commercial exception or the conversion/settlement benefits justify the cost.

## Regulatory and architecture gate

Banque du Liban Decision 13790, Article 39, states that non-bank payment facilitators (including payment gateways and third-party processors) require prior BDL licensing and PCI DSS compliance. This does not by itself decide ZEEMARK's legal classification. The exact marketplace flow must be reviewed with the licensed provider and Lebanese counsel so that customer funds are processed and settled within the provider's permitted model.

Official BDL source: https://www.banqueduliban.gov.lb/CB%20Com/Laws%20And%20Regulations/Basic%20Circulars/Decision_13790_EN%C2%A711334_3.pdf

## Decision posture

- Keep Whish Pay as the first low-fixed-cost enquiry, but do not assume its payment-link service is equivalent to a full card gateway or that it supports supplier settlement.
- Keep MontyPay as a documented licensed-gateway alternative, not an approved choice. Its published fixed fees are a material early-stage cost.
- Do not integrate or promise a payment method until written confirmation covers merchant eligibility, marketplace use, fees, currencies, settlement, refunds, disputes, API/webhooks and any reserve/hold rules.
- Feed the exact provider fees and settlement timing into the order-contribution calculator before approving a SKU or free-shipping threshold.
