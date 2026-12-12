// Pure pricing logic — same rules as current_price() in db/schema.sql.
export type PricingInput = {
  regularPrice: number;
  discountEnabled: boolean;
  discountPercent?: number | null;
  offerPrice?: number | null; // if set, overrides percent
  offerStart?: string | null;
  offerEnd?: string | null;
};

export type PriceResult = {
  regular: number;
  current: number;
  saving: number;
  percent: number;
  offerActive: boolean;
  offerEnd: string | null;
};

export function computePrice(p: PricingInput, now: Date = new Date()): PriceResult {
  const inWindow =
    (!p.offerStart || now >= new Date(p.offerStart)) &&
    (!p.offerEnd || now <= new Date(p.offerEnd));
  const offerActive = p.discountEnabled && inWindow;

  let current = p.regularPrice;
  if (offerActive) {
    current =
      p.offerPrice != null
        ? p.offerPrice
        : Math.round(p.regularPrice * (1 - (p.discountPercent ?? 0) / 100) * 100) / 100;
  }
  current = Math.max(0, Math.min(current, p.regularPrice));
  const saving = Math.round((p.regularPrice - current) * 100) / 100;
  const percent = p.regularPrice > 0 ? Math.round((saving / p.regularPrice) * 100) : 0;
  return {
    regular: p.regularPrice,
    current,
    saving,
    percent,
    offerActive: offerActive && saving > 0,
    offerEnd: offerActive ? p.offerEnd ?? null : null,
  };
}

const BN = "০১২৩৪৫৬৭৮৯";
export const toBn = (v: number | string) => String(v).replace(/\d/g, (d) => BN[+d]);
export const taka = (n: number) => "৳" + toBn(Number.isInteger(n) ? n : n.toFixed(2));
