export type CampaignObjective =
  | "product_launch"
  | "traffic"
  | "engagement"
  | "hot_deal"
  | "brand_awareness";

export type CampaignChannel = "instagram" | "tiktok" | "facebook" | "homepage";
export type CampaignFormat = "story" | "feed" | "reel" | "banner";
export type CampaignTone = "premium" | "minimal" | "playful" | "direct";
export type CampaignLanguage = "en" | "ar";

export type CampaignBriefInput = {
  productName: string;
  category: string;
  verifiedFacts: string;
  objective: CampaignObjective;
  channel: CampaignChannel;
  format: CampaignFormat;
  tone: CampaignTone;
  language: CampaignLanguage;
  callToAction: string;
  price: string;
  discount: string;
};

export type CampaignDraft = {
  title: string;
  aspectRatio: string;
  caption: string;
  creativePrompt: string;
  reviewChecklist: string[];
};

const objectiveLabels: Record<CampaignObjective, string> = {
  product_launch: "product launch",
  traffic: "store traffic",
  engagement: "audience engagement",
  hot_deal: "approved Hot Deal",
  brand_awareness: "brand awareness",
};

const channelLabels: Record<CampaignChannel, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  facebook: "Facebook",
  homepage: "ZEEMARK homepage",
};

const formatLabels: Record<CampaignFormat, string> = {
  story: "Story",
  feed: "Feed post",
  reel: "Reel / short video",
  banner: "Homepage banner",
};

const aspectRatios: Record<CampaignFormat, string> = {
  story: "9:16",
  feed: "4:5",
  reel: "9:16",
  banner: "16:9",
};

const toneLabels: Record<CampaignTone, string> = {
  premium: "premium and refined",
  minimal: "clean and minimal",
  playful: "friendly and playful",
  direct: "clear and direct",
};

const discountClaimPattern = /\b(discount|off|save|sale|خفض|خصم|تخفيض|وفر)\b|%/i;

function clean(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

export function buildCampaignDraft(input: CampaignBriefInput): CampaignDraft {
  const productName = clean(input.productName);
  const category = clean(input.category);
  const verifiedFacts = clean(input.verifiedFacts);
  const callToAction = clean(input.callToAction);
  const price = clean(input.price);
  const discount = clean(input.discount);

  if (!productName) throw new Error("Product name is required");
  if (!category) throw new Error("Product category is required");
  if (!verifiedFacts) throw new Error("Verified product facts are required");
  if (!callToAction) throw new Error("A call to action is required");
  if (discountClaimPattern.test(callToAction) && !discount) {
    throw new Error("Discount claims must include a verified discount value");
  }
  if (input.objective === "hot_deal" && !discount && !price) {
    throw new Error("A Hot Deal requires a verified price or discount");
  }

  const title = productName + " — " + objectiveLabels[input.objective];
  const productLine = input.language === "ar"
    ? "اكتشف " + productName + ". " + verifiedFacts + "."
    : "Discover " + productName + ". " + verifiedFacts + ".";
  const priceLine = price
    ? (input.language === "ar" ? "السعر: " : "Price: ") + price + "."
    : "";
  const discountLine = discount
    ? (input.language === "ar" ? "العرض المؤكد: " : "Verified offer: ") + discount + "."
    : "";
  const ctaLine = input.language === "ar" ? "تسوق الآن: " + callToAction : callToAction;
  const caption = [productLine, priceLine, discountLine, ctaLine].filter(Boolean).join("\n\n");

  const creativePrompt = [
    "Create a " + formatLabels[input.format] + " for " + channelLabels[input.channel] + ".",
    "Campaign objective: " + objectiveLabels[input.objective] + ".",
    "Product: " + productName + ".",
    "Category: " + category + ".",
    "Verified product facts (use exactly; do not add claims): " + verifiedFacts + ".",
    "Visual tone: " + toneLabels[input.tone] + ".",
    "Canvas ratio: " + aspectRatios[input.format] + ".",
    price ? "Verified price to display exactly: " + price + "." : "Do not add a price.",
    discount ? "Verified offer to display exactly: " + discount + "." : "Do not add a discount, sale badge, crossed-out price, or urgency claim.",
    "Use only approved ZEEMARK product imagery as the product reference.",
    "Do not alter the product shape, material, color, dimensions, logo, packaging, or included accessories.",
    "Do not invent stock levels, delivery promises, certifications, reviews, guarantees, or product benefits.",
    "Keep all generated decorative elements separate from the actual product.",
    "Leave clear safe areas for the approved ZEEMARK logo and reviewed text overlays.",
    "Create a preview only. Do not publish, schedule, or spend advertising budget."
  ].join("\n");

  return {
    title,
    aspectRatio: aspectRatios[input.format],
    caption,
    creativePrompt,
    reviewChecklist: [
      "Product appearance matches the approved source image.",
      "Every product statement matches the verified product record.",
      "Price and discount match the current approved offer, if shown.",
      "Image, model, music, font and template usage rights are recorded.",
      "Correct channel dimensions and safe areas are used.",
      "A ZEEMARK staff member approved the final asset before publication."
    ]
  };
}
