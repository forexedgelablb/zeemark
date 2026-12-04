# ZEEMARK-LB — Lebanon COD and last-mile partner research

**Research snapshot:** 4 December 2026  
**Purpose:** identify local operators that can collect customer payments and remit them to ZEEMARK. This is desk research from public provider pages; no provider has been contacted, quoted or contracted.

## Critical operating distinction

A Lebanon COD courier normally collects money only when it delivers a parcel already available for local pickup/dispatch. That does **not** automatically mean a China marketplace seller can send an individual parcel directly to the courier and have the courier collect cash on the supplier's behalf.

For ZEEMARK's no-personal-inventory model, each candidate must confirm in writing:
- Can the courier collect from a supplier's premises or nominated third-party fulfillment point?
- Can it accept an order created by ZEEMARK when the product is held by the supplier, not by ZEEMARK?
- Who is the merchant/shipper of record?
- Can COD proceeds be remitted to ZEEMARK, and can ZEEMARK then settle the supplier?
- What are delivery, pickup, return-to-sender, failed-delivery, COD collection and settlement fees?
- What is the payout schedule, currency and reconciliation format?
- Does the courier require the stock to be physically stored at its warehouse?

**Current conclusion:** local COD infrastructure exists, but it does not yet prove the full cross-border supplier-to-customer, COD-funded supplier settlement flow. This needs a provider-specific agreement and a supplier agreement.

## Provider shortlist

| Provider | Publicly stated service | Publicly stated settlement | Fit for ZEEMARK cloud-warehouse model | Unresolved items |
|---|---|---|---|---|
| [Wakilni](https://wakilni.com/e-commerce) | E-commerce fulfillment, order sync, pickup from shop/home/Wakilni warehouse, local delivery, cash or card on delivery, API/plugins | Weekly or twice-monthly paybacks are described; another page section refers to bi-monthly/monthly options depending on agreement | **Good candidate** for local supplier pickup and COD if it agrees to collect directly from supplier premises | Confirm supplier-origin pickup, no warehousing requirement, exact rates, payout day/currency, return fees and API eligibility |
| [Aramex Lebanon](https://www.aramex.com/lb/en/services-solutions/fulfillmentapp) | E-commerce fulfillment portal, COD support, secure settlements, APIs, order sync, real-time rates, returns and shipment tracking | Settlement timing and fees not published on the page reviewed | **Good candidate** for formal API/operations integration if business account terms fit | Confirm domestic Lebanon COD coverage, pickup from third-party supplier, remittance timing/currency, fees, account minimums and returns |
| [MIK Express](https://mikexpress.com/) | Lebanon-wide local delivery, daily scheduled pickups, COD for businesses, custom integrations and tracking | Homepage advertises daily COD payouts; its detailed COD page says timing and fees depend on the merchant account and must be agreed | **Good candidate** for local supplier pickup and COD, subject to written settlement terms | Reconcile the different payout descriptions; confirm supplier-site pickup, exact fee card, API access and return/failed-delivery costs |
| [Khazzin](https://www.khazzin.com/) | 3PL fulfillment, warehousing, WMS, pick/pack, multi-carrier delivery, COD and returns | Provider states COD settlement within 72 hours | **Conditional**: attractive settlement claim, but core model stores products in its Beirut warehouse | Ask if it can fulfill supplier-owned stock without ZEEMARK buying or owning it; minimums, fees, title/ownership, returns and access controls |
| [MEGO](https://megolebanon.com/) | E-commerce delivery, pickup, COD collection, tracking, warehouse scanning and merchant settlement reporting | Payout timing not stated on public page reviewed | **Potential** for order orchestration and local COD | Confirm actual legal entity, pickup model, settlement SLA, rate card, coverage, API and supplier-held stock support |
| [Droply](https://droplydelivery.com/) | Local delivery, COD collection tracking and merchant app; published coverage mentions Beirut, Tripoli and Saida | Settlement timing and fees not stated | **Potential local courier** for a limited pilot if coverage and settlement terms fit | Confirm full Lebanon coverage, pickup from supplier, daily/weekly remittance, pricing, returns and integrations |
| [iCARRY](https://icarry.com/faq) | Logistics orchestration across multiple carriers in Lebanon, COD and failed-delivery follow-up | Depends on the selected carrier/account; no public fixed remittance term verified | **Potential aggregator** if it can route orders to a suitable local COD carrier | Confirm supported Lebanon carriers, merchant of record, settlement reconciliation, API and supplier pickup |

## Public facts checked

### Wakilni
- Its e-commerce fulfillment workflow describes order sync, pickup from the shop/home/Wakilni warehouse, delivery and COD collection.
- It says COD may be cash or card in an agreed currency, and paybacks can be weekly or twice monthly.
- It publishes coverage zones: Beirut/Jnah to Dbayeh and Baabda in Zone A, with other areas in Zone B.
- It supports API/plugins for Shopify, Ecomz and WooCommerce.
- It also offers optional rented storage shelves. ZEEMARK should ask for a pickup-only arrangement from supplier premises and avoid paid storage unless specifically approved.

### Aramex
- Its Lebanon e-commerce fulfillment page lists COD support and secure settlements, real-time rates, pickups, tracking, returns, API integrations and business-account onboarding.
- It requires a business account and account-manager setup.
- The public page does not state the actual COD payout schedule or merchant pricing.

### MIK Express
- Its website describes daily scheduled pickups, 24–48-hour local delivery, COD and custom integrations.
- The homepage advertises daily payout of collected cash.
- Its dedicated COD page says settlement timing and fees depend on the merchant account and are not publicly listed. Treat the merchant-specific written quote as controlling.

### Khazzin
- Its website states COD collection and 72-hour settlement, national coverage, and a fulfillment hub in Beirut.
- Its core fulfillment workflow requires stock to be sent to its warehouse for inspection, barcode tracking, storage and pick/pack.
- It may be a useful outsourced cloud-warehouse partner only if supplier-owned stock can be stored/controlled without ZEEMARK purchasing inventory or accepting stock liability. This has not been confirmed.

### MEGO / Droply / iCARRY
- Their public pages describe COD collection, tracking or merchant settlement reporting, but the reviewed public material does not establish exact remittance timing, rates or a direct-from-supplier pickup agreement.
- They remain enquiry candidates, not approved logistics partners.

## Preferred ZEEMARK payment architecture to negotiate

**Customer order → supplier confirms stock → supplier releases parcel to contracted local pickup/fulfillment point → courier delivers and collects COD → courier remits collected funds to ZEEMARK → ZEEMARK reconciles the delivery and pays the supplier under an agreed post-delivery settlement window.**

This is a target design, not an existing integration or confirmed contract. It only works if:
1. Supplier-owned inventory is already inside Lebanon or the supplier can legally/importantly deliver the order into the courier network.
2. The local courier accepts third-party supplier pickups and identifies ZEEMARK as the merchant/payee.
3. The supplier agrees to wait until COD funds clear, with an agreed reserve for failed delivery, refunds and returns.
4. The legal importer, customs payer and customer-facing seller are defined.
5. Cash, card-on-delivery, USD/LBP currency and FX conversion are contractually specified.

### Why China direct dropshipping is a separate flow

A parcel shipped from China to a Lebanese customer does not automatically enter a local courier's domestic pickup network. It may require cross-border carriage, customs clearance, taxes/duties and a local last-mile handoff. A domestic COD courier's service page is not proof that it can collect payment on an international parcel or remit funds to a Chinese seller. Do not assume this path works until the international carrier and local last-mile partner confirm it together.

## Questions to send to every COD provider

1. Can you collect a parcel from a supplier's warehouse or third-party location, not ZEEMARK's own office/warehouse?
2. Can you onboard ZEEMARK as merchant while the supplier owns the product until delivery?
3. Can you deliver a parcel whose seller/supplier is outside Lebanon, after customs clearance, and collect COD?
4. Can you accept orders through API/webhook or portal import? Please provide API documentation and sandbox access.
5. What is the price per delivery by zone and weight/size?
6. What are pickup, COD, cash handling, card-on-delivery, insurance, return-to-sender and second-attempt fees?
7. What is the COD settlement schedule: daily, 48 hours, 72 hours, weekly or twice monthly? When does the clock start?
8. In which currencies do you collect and remit? Can you remit the exact collected currency?
9. Can you remit to a ZEEMARK business account and provide order-level reconciliation?
10. What happens if the customer refuses, changes the order, pays partially, or returns the item?
11. Can the parcel be neutral-branded and carry no supplier invoice or promotional insert?
12. What documents and company registration are required to open an account?

## Pilot recommendation

- First compare **Wakilni, MIK Express and Aramex** for pickup-only COD from a local supplier or a supplier-owned local stock point.
- Compare **Khazzin** only as an optional third-party warehouse/fulfillment model, and only if it can hold supplier-owned stock with no ZEEMARK inventory purchase.
- Keep **MEGO, Droply and iCARRY** as secondary enquiries.
- Do not build an automatic payout or supplier settlement feature until one provider and one supplier sign compatible written terms.
- No rate, payout schedule or provider capability in this document is a negotiated ZEEMARK offer.

## References

- [Wakilni e-commerce fulfillment](https://wakilni.com/e-commerce)
- [Aramex Lebanon e-commerce fulfillment](https://www.aramex.com/lb/en/services-solutions/fulfillmentapp)
- [MIK Express](https://mikexpress.com/)
- [MIK Express COD terms overview](https://mikexpress.com/cash-on-delivery/)
- [Khazzin](https://www.khazzin.com/)
- [MEGO Lebanon](https://megolebanon.com/)
- [Droply](https://droplydelivery.com/)
- [iCARRY FAQ](https://icarry.com/faq)

**Status:** public desk research only. No quote requested, no merchant account opened, no courier integration activated and no settlement agreement confirmed.
