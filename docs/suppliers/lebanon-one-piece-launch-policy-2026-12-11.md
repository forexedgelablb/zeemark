# ZEEMARK Lebanon — One-Piece Launch Sourcing Rule
Date: 2026-12-11

## Commercial rule
ZEEMARK LB launches with single-unit customer ordering. A customer must be able to buy **one individual unit** of a product. Do not publish an item if the supplier listing or confirmed quote requires a minimum of 2, 5, 6, 10, 12, 30, 50 or more units.

This is a product-level qualification rule. An Alibaba listing marked MOQ 1 is only a candidate signal; it does not establish that the supplier will dropship one unit to a Lebanese customer, provide neutral packaging, ship economically, or accept ZEEMARK's payment terms.

## Initial MOQ-1 listing shortlist
Snapshots from Alibaba search/catalogue pages reviewed 2026-12-11. Prices and seller metrics are platform-displayed and can change; they are not quotes, audits, or verified landed costs.

| Supplier | Example listing | Displayed unit price | Displayed MOQ | Platform signal | Qualification status |
|---|---|---:|---:|---|---|
| Dongguan Jingeer Jewelry Co., Ltd. | Custom 316L stainless-steel OEM/ODM jewellery | USD 0.99 | 1 piece | 9 years; 4.9/5 (37); 328 sold | Candidate only; exact stock SKU and customization fee must be separated |
| Shenzhenshi Saidiwei Jewelry Co., Ltd. | 3mm 316L / 18K PVD necklace and chain variants | USD 1.90; other listing USD 1.50–4.60 | 1 piece | 8 years; around 4.7/5; listing review count varies | Candidate only |
| YIWU JUXIN JEWELRY CO., LTD. | 6–14mm 316L 14K PVD flat Monaco Cuban bracelet | USD 5.60–9.20 | 1 piece | 2 years; 4.6/5 (35); 58 sold | Candidate only |
| Guangzhou Oahlan Jewelry Co., Ltd. | 316L Cuban-link bracelet | USD 1.11–3.28 | 1 piece | 5 years; 4.7/5 (307); 3 sold | Candidate only; low sales count |
| Yiwu Xinxiu Commerce Co., Ltd. | 316L 18K PVD Cuban-link bracelet | USD 4.32–13.68 | 1 piece | 18 years; 4.7/5 (212); 1 sold | Candidate only; low sales count |
| Foshan Yiss Fera Import & Export Co., Ltd. | YF7016 316L 18K PVD double-layer zircon ring | about USD 3.28 | 1 piece | 5 years; 4.6/5 (188); 504 sold | Candidate only |
| Yiwu Zhixi E-Commerce Firm | 316L geometric zircon choker | USD 3.46–4.97 | 1 piece | 2 years; 4.7/5 (88); 3 sold | Candidate only; low sales count |
| Yiwu Shangjie Jewelry Co., Ltd. | Personalized 316L earrings/necklace set | USD 5.85–13.49 | 1 piece | 13 years; 4.5/5 (354); 188 sold | Candidate only; confirm set contents and personalization constraints |

Source pages:
- https://www.alibaba.com/countrysearch/CN/316l-stainless-steel-jewellery.html
- https://www.alibaba.com/wholesale/316l-stainless-steel-jewelry.html
- https://www.alibaba.com/wholesale/stainless-steel-jewelry-316l.html
- https://www.alibaba.com/countrysearch/CN/316l-stainless-steel-jewelry.html
- https://www.alibaba.com/wholesale/316l-stainless-steel-necklace-for-men.html

## Hard qualification gate before publishing
For each exact SKU/variant, obtain written supplier confirmation of:
1. One-piece order acceptance for that exact variant (including colour, size, length and packaging).
2. Current available stock and a dated unit quote.
3. Actual material specification (316L certificate/test evidence where claimed) and PVD/plating details.
4. Exact shipping cost and delivery estimate to Lebanon for one unit; clarify courier, tracking and whether duties/taxes are prepaid or due on arrival.
5. Whether supplier ships directly to the end customer; neutral packaging and no supplier invoice/marketing inserts.
6. Payment timing, cancellation, damaged/defective item remedy and return/refund terms.
7. Permission to use the supplier's product images and descriptions, or approved ZEEMARK-owned images.

Reject or hold if any of these are unknown. Do not infer dropshipping, Lebanon delivery, no-prepayment terms, material quality, image rights, or stock from an MOQ-1 badge.

## Pricing and order controls
- Landed variable cost must include one-unit supplier price + one-unit freight + import/clearance/tax exposure + packaging/handling + delivery subsidy (if any) + payment fee + returns/defect reserve.
- Customer delivery fee is displayed separately from product price and not counted as product margin.
- Price only after the one-unit landed quote is known. Do not use bulk tier prices to price a one-piece customer order.
- Do not list a product if the one-unit shipping cost destroys the target contribution margin.
- The order-request backend currently validates quantities from 1 to 10 and its database order function selects only approved, in-stock, published products with an approved supplier and active customer price. It does not impose a supplier MOQ. This means the checkout can accept quantity 1, but the catalogue must only publish SKUs that pass the one-piece supplier gate.

## Current implementation/data status
- The Lebanon database currently has supplier candidates only; supplier records remain pending review until qualification.
- Do not create product records from catalogue search snippets. An exact item URL/SKU, live price, stock, one-piece shipping, image permission and landed cost evidence are required.
- Do not mark a supplier approved merely because one of its listings shows MOQ 1.
- No supplier RFQs have been sent and no purchase has been made.

## Immediate sourcing sequence
1. Request a one-piece delivered quote to Lebanon for the Jingeer, Saidiwei, JUXIN, Oahlan and Yiss Fera candidate SKUs.
2. Compare single-unit freight and delivery reliability; prioritize local Lebanon wholesalers if they can supply one piece with confirmed stock.
3. Select the first 10–15 products only after the above gate, then add exact product-level supplier terms and publish them.
