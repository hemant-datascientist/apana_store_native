// bun run lib/refundLine.check.ts
// Each assertion is a way to mislead a customer about their money (magicpin drill 6).
import { istDate, refundLine, rupeeText } from "./refundLine";

let fail = 0;
const t = (ok: boolean, msg: string) => { console.log(`${ok ? "ok  " : "FAIL"} ${msg}`); if (!ok) fail++; };

const base = { status: "cancelled", paymentMode: "online", paymentStatus: "pending", totalCents: 24050, refund: null };

t(rupeeText(12400000) === "₹1,24,000", "Indian grouping: ₹1,24,000");
t(rupeeText(24050) === "₹240.50", "paise shown when present");
t(rupeeText(5) === "₹0.05", "five paise is ₹0.05, not ₹0.5");
t(istDate("2026-12-03T19:00:00Z") === "4 Dec 2026", "date is India's: 19:00 UTC is already the 4th");

const full = refundLine({ ...base, paymentStatus: "refunded", refund: { amount_cents: 24050, refunded_at: "2026-12-03T10:00:00Z" } });
t(full === "₹240.50 refunded on 3 Dec 2026, to the way you paid.", "full refund: exact amount + date");
const part = refundLine({ ...base, status: "delivered", paymentStatus: "paid", refund: { amount_cents: 5000, refunded_at: "2026-12-03T10:00:00Z" } });
t(part === "₹50 of ₹240.50 refunded on 3 Dec 2026, to the way you paid.", "part refund says it is part of the total, never looks like a short refund");
t(refundLine({ ...base, paymentStatus: "refunded" }) === "Refund of ₹240.50 is on its way, to the way you paid.", "refunded but not sent yet: on its way, with amount");
t(refundLine(base) === "Nothing was charged.", "cancelled online order never paid: nothing charged");
t(refundLine({ ...base, status: "rejected" }) === "Nothing was charged.", "shop refused before payment: nothing charged");
t(refundLine({ ...base, paymentStatus: "paid" }) === null, "paid + cancelled, no refund marked: never claim nothing was charged");
t(refundLine({ ...base, paymentMode: "cod" }) === null, "cash order: no money line");
t(refundLine({ ...base, paymentMode: "ondc" }) === null, "ONDC order: the buyer app states the money");
t(refundLine({ ...base, status: "accepted" }) === null, "live unpaid order: no line");

console.log(fail ? `${fail} FAILED` : "all passed");
process.exit(fail ? 1 : 0);
