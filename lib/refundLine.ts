// What happened to the customer's money on an order, in one line (magicpin drill 6).
// A cancelled order that says only "cancelled" leaves the customer asking support
// whether they were charged and when the money comes back. This answers both:
// the exact amount, and the date it was sent; or that nothing was taken.

export interface RefundInput {
  status: string;             // server status: cancelled | rejected | delivered | …
  paymentMode: string;        // cod | online | upi | ondc | …
  paymentStatus: string;      // pending | paid | refunded | failed
  totalCents: number;
  refund: { amount_cents: number; refunded_at: string } | null;
}

const IST_MS = 5.5 * 60 * 60 * 1000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "3 Dec 2026", in India time. Hand-made: toLocaleString differs across Hermes builds. */
export function istDate(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  const d = new Date(t + IST_MS);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** ₹ with Indian grouping, paise only when there are paise: ₹1,24,000, ₹120.50. */
export function rupeeText(cents: number): string {
  const whole = String(Math.floor(cents / 100)).replace(/(\d)(?=(\d\d)+\d$)/g, "$1,");
  const paise = cents % 100;
  return `₹${whole}${paise ? `.${String(paise).padStart(2, "0")}` : ""}`;
}

export function refundLine(o: RefundInput): string | null {
  // Money given back: always say so, on any order (a part cancellation refunds a live order too).
  if (o.refund) {
    const amt = rupeeText(o.refund.amount_cents);
    const when = istDate(o.refund.refunded_at);
    return o.refund.amount_cents < o.totalCents
      ? `${amt} of ${rupeeText(o.totalCents)} refunded on ${when}, to the way you paid.`
      : `${amt} refunded on ${when}, to the way you paid.`;
  }
  // Marked refunded, but the queue has not sent it yet: say it is coming, with the amount.
  if (o.paymentStatus === "refunded") {
    return `Refund of ${rupeeText(o.totalCents)} is on its way, to the way you paid.`;
  }
  const ended = o.status === "cancelled" || o.status === "rejected";
  if (!ended) return null;
  // Paid and ended but no refund marked: never claim nothing was charged.
  if (o.paymentStatus === "paid") return null;
  // Cash is never taken before the goods arrive; ONDC money is the buyer app's to state.
  if (o.paymentMode === "cod" || o.paymentMode === "ondc") return null;
  return "Nothing was charged.";
}
