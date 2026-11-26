// bun run lib/geo.check.ts — isUsablePoint: what may count as the customer's location.
import { isUsablePoint } from "./geo";

let fails = 0;
const ok = (cond: boolean, what: string) => { console.log(`${cond ? "ok  " : "FAIL"} ${what}`); if (!cond) fails++; };

ok(isUsablePoint(20.9905, 75.5612), "Jalgaon is a usable point");
ok(!isUsablePoint(0, 0), "0,0 (the Atlantic) is not — the old search pick stored exactly this");
ok(!isUsablePoint(NaN, NaN), "missing coordinates (NaN from Mappls search) are not");
ok(!isUsablePoint(undefined, undefined), "no coordinates at all are not");
ok(!isUsablePoint("20.99", "75.56"), "strings are not numbers");
ok(!isUsablePoint(51.5, -0.12), "a point outside India is not");
ok(isUsablePoint(34.08, 74.8) && isUsablePoint(8.08, 77.55), "Srinagar and Kanyakumari both are");

if (fails) { console.error(`${fails} failed`); process.exit(1); }
console.log("geo: all passed");
