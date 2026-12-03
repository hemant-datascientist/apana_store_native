// bun run lib/payStage.check.ts
// Each assertion is a way to show "Pay now" when the server would refuse it, or
// hide it when the customer must pay.
import { countdown, payStage } from "./payStage";

let fail = 0;
const t = (ok: boolean, msg: string) => { console.log(`${ok ? "ok  " : "FAIL"} ${msg}`); if (!ok) fail++; };

const now = Date.parse("2026-12-03T12:00:00Z");
const iso = (dMs: number) => new Date(now + dMs).toISOString();
const base = { status: "accepted", paymentMode: "online", paymentStatus: "pending", riderSearchUntil: null, paymentDueAt: null, confirmedAt: null };

t(payStage({ ...base, status: "pending" }, now).kind === "waiting_shop", "pending → waiting for the shop, no pay button");
t(payStage({ ...base, riderSearchUntil: iso(600_000) }, now).kind === "finding_rider", "accepted, no rider → finding rider, no pay button");
const p = payStage({ ...base, paymentDueAt: iso(300_000) }, now);
t(p.kind === "pay_now" && p.dueAt === now + 300_000, "pay window open → Pay now with its deadline");
t(payStage({ ...base, paymentDueAt: iso(-1) }, now).kind === "pay_window_closed", "window passed → no pay button");
t(payStage({ ...base, paymentDueAt: iso(300_000), confirmedAt: iso(0) }, now).kind === "confirmed", "paid → confirmed, never Pay now again");
t(payStage({ ...base, paymentStatus: "paid", paymentDueAt: iso(300_000) }, now).kind === "confirmed", "payment_status paid wins over an open window");
t(payStage({ ...base, paymentMode: "ondc" }, now).kind === "confirmed", "ONDC order is confirmed from the start");
t(payStage({ ...base, status: "cancelled", paymentDueAt: iso(300_000) }, now).kind === "closed", "cancelled order never shows Pay now");
t(payStage({ ...base, status: "ready", confirmedAt: iso(0) }, now).kind === "confirmed", "ready + confirmed → normal tracking");
t(countdown(now + 300_000, now) === "5:00", "countdown 5:00");
t(countdown(now + 61_500, now) === "1:02", "countdown rounds up seconds");
t(countdown(now - 5_000, now) === "0:00", "countdown never negative");

if (fail) { console.error(`${fail} FAILED`); process.exit(1); }
console.log("ALL PASS");
