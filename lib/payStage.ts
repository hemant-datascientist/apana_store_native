// ============================================================
// PAY STAGE — where an order stands before the shop may start (backend 0219).
//
// The customer pays only once everyone who must act has said yes:
//   delivery  shop accepts → a delivery partner accepts → customer pays
//   pickup    shop accepts → customer pays (online) or pays at the counter
// Nothing is charged before that, and the shop does not pack or cook before it.
//
// One function, read by the tracking screen AND the order list, so the two
// cannot disagree about whether a "Pay now" button is real. A button shown when
// the server would refuse the payment is a dead button the customer keeps tapping.
// ============================================================

export interface PayStageInput {
  status: string;
  paymentMode: string;
  paymentStatus: string;
  riderSearchUntil: string | null;
  paymentDueAt: string | null;
  confirmedAt: string | null;
  /** What the customer pays now (paise). It can change after checkout when an ONDC partner carries it. */
  totalCents?: number;
  /** Money given back on this order (drill 6), when the server sent it. */
  refund?: { amount_cents: number; refunded_at: string } | null;
}

export type PayStage =
  | { kind: "waiting_shop" }
  | { kind: "finding_rider"; until: number | null }
  | { kind: "pay_now"; dueAt: number }
  | { kind: "pay_window_closed" }
  | { kind: "confirmed" }
  | { kind: "closed" };

const ms = (iso: string | null): number | null => {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : t;
};

export function payStage(o: PayStageInput, now = Date.now()): PayStage {
  if (["cancelled", "rejected", "delivered"].includes(o.status)) return { kind: "closed" };
  if (o.status === "pending") return { kind: "waiting_shop" };
  if (o.confirmedAt || o.paymentMode === "ondc" || o.paymentStatus === "paid") return { kind: "confirmed" };
  const due = ms(o.paymentDueAt);
  if (due != null) return due > now ? { kind: "pay_now", dueAt: due } : { kind: "pay_window_closed" };
  return { kind: "finding_rider", until: ms(o.riderSearchUntil) };
}

/** "4:05" — minutes and seconds left, never negative. */
export function countdown(dueAt: number, now = Date.now()): string {
  const s = Math.max(0, Math.ceil((dueAt - now) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** The plain-words line for a stage the customer has to wait through, or null. */
export function payStageLine(stage: PayStage, pickup: boolean): string | null {
  switch (stage.kind) {
    case "waiting_shop":
      return "Waiting for the shop to accept. Nothing is charged yet.";
    case "finding_rider":
      return "The shop accepted. Finding a delivery partner — you pay only once one accepts.";
    case "pay_now":
      return pickup
        ? "The shop accepted. Pay now so it can pack your order."
        : "A delivery partner accepted. Pay now so the shop can start.";
    case "pay_window_closed":
      return "The time to pay ran out. The order is being cancelled — nothing was charged.";
    default:
      return null;
  }
}
