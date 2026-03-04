import React, { useState, useCallback } from "react";

// ── SuperOps brand tokens ──────────────────────────────────────────────────
const C = {
  bg:         "#11021A",   // Not black
  surface:    "#170426",   // Deep purple
  surfaceUp:  "#1E0630",   // Slightly lifted card
  border:     "#2D0F42",   // Subtle border
  pink:       "#FF0055",   // Super pink (primary CTA)
  pinkDark:   "#E6004C",   // Super dark pink
  aqua:       "#7794EF",   // Aqua accent
  sage:       "#65CB9A",   // Sage (success/savings)
  sun:        "#F9D24B",   // Sun (warning/formula)
  violet:     "#6F60BF",   // Violet
  white:      "#FFFFFF",
  notWhite:   "#F7F7F7",
  neutral40:  "#C0C5CA",
  neutral60:  "#5D6369",
  neutral70:  "#4D4D4D",
};

const PRICING = {
  monthly: {
    superplus: [{ up: 150, rate: 2.5 }, { up: 500, rate: 2.3 }, { up: 1000, rate: 2.1 }, { up: Infinity, rate: 2.0 }],
    primeplus: [{ up: 150, rate: 2.5 }, { up: 500, rate: 2.3 }, { up: 1000, rate: 2.1 }, { up: Infinity, rate: 2.0 }],
    prime:     [{ up: 100, rate: 1.5 }, { up: 500, rate: 1.4 }, { up: 1000, rate: 1.3 }, { up: Infinity, rate: 1.2 }],
  },
  annual: {
    superplus: [{ up: 150, rate: 2.2 }, { up: 500, rate: 2.1 }, { up: 1000, rate: 1.9 }, { up: Infinity, rate: 1.8 }],
    primeplus: [{ up: 150, rate: 2.2 }, { up: 500, rate: 2.1 }, { up: 1000, rate: 1.9 }, { up: Infinity, rate: 1.8 }],
    prime:     [{ up: 100, rate: 1.3 }, { up: 500, rate: 1.2 }, { up: 1000, rate: 1.1 }, { up: Infinity, rate: 1.0 }],
  },
};

function calcTiered(devices, slabs) {
  let total = 0, prev = 0;
  const breakdown = [];
  for (const slab of slabs) {
    if (devices <= prev) break;
    const cap = slab.up === Infinity ? devices : slab.up;
    const count = Math.min(devices, cap) - prev;
    const amount = count * slab.rate;
    breakdown.push({ from: prev + 1, to: prev + count, count, rate: slab.rate, amount });
    total += amount;
    prev = cap;
    if (prev >= devices) break;
  }
  return { total, breakdown };
}

function daysInMonth(y, m) { return new Date(y, m + 1, 0).getDate(); }
function fmt(n) { return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

const PLAN_LABELS = { superplus: "Super Plus", primeplus: "Prime Plus", prime: "Prime" };

// ── Styled primitives ──────────────────────────────────────────────────────
const Card = ({ children, style = {} }) => (
  <div style={{ background: C.surfaceUp, border: `1px solid ${C.border}`, borderRadius: 16, padding: "24px", marginBottom: 16, ...style }}>
    {children}
  </div>
);

const Label = ({ children }) => (
  <div style={{ color: C.neutral40, fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 8 }}>
    {children}
  </div>
);

const Input = ({ style = {}, ...props }) => (
  <input
    style={{
      width: "100%", boxSizing: "border-box",
      background: C.surface, border: `1px solid ${C.border}`,
      borderRadius: 10, padding: "11px 14px",
      color: C.white, fontSize: 14, outline: "none",
      fontFamily: "inherit", ...style
    }}
    {...props}
  />
);

const Select = ({ children, ...props }) => (
  <select
    style={{
      width: "100%", boxSizing: "border-box",
      background: C.surface, border: `1px solid ${C.border}`,
      borderRadius: 10, padding: "11px 14px",
      color: C.white, fontSize: 14, outline: "none",
      fontFamily: "inherit", appearance: "none",
      backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath fill='%235D6369' d='M6 8L1 3h10z'/%3E%3C/svg%3E")`,
      backgroundRepeat: "no-repeat", backgroundPosition: "right 14px center",
    }}
    {...props}
  >
    {children}
  </select>
);

const ToggleBtn = ({ active, onClick, children }) => (
  <button
    onClick={onClick}
    style={{
      flex: 1, padding: "11px 0", fontSize: 13, fontWeight: 600, border: "none",
      cursor: "pointer", transition: "all 0.15s",
      background: active ? C.pink : "transparent",
      color: active ? C.white : C.neutral40,
      borderRadius: 8,
    }}
  >
    {children}
  </button>
);

const ApplyBtn = ({ onClick, dirty }) => (
  <button
    onClick={onClick}
    style={{
      width: "100%", padding: "14px 0", marginTop: 8,
      background: dirty ? C.pink : C.pinkDark,
      color: C.white, border: "none", borderRadius: 12,
      fontSize: 15, fontWeight: 700, cursor: "pointer",
      letterSpacing: "0.02em",
      boxShadow: dirty ? `0 0 24px ${C.pink}55` : "none",
      transition: "all 0.2s",
    }}
  >
    {dirty ? "⚡ Calculate Proration" : "✓ Calculated"}
  </button>
);

// ── Main component ─────────────────────────────────────────────────────────
export default function App() {
  const today = new Date();
  const defaultDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

  // Staged (form) state
  const [form, setForm] = useState({
    plan: "superplus", tenure: "monthly",
    devices: "", startDate: defaultDate,
    discountType: "percent", discountValue: "",
  });

  // Applied (calculated) state
  const [applied, setApplied] = useState(null);
  const [result, setResult] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState("");

  const update = (key, val) => {
    setForm(f => ({ ...f, [key]: val }));
    setDirty(true);
  };

  const calculate = useCallback(() => {
    const d = parseInt(form.devices);
    if (!d || d <= 0) { setError("Please enter a valid number of devices."); return; }
    if (!form.startDate) { setError("Please select a start date."); return; }
    setError("");

    const date = new Date(form.startDate + "T00:00:00");
    const year = date.getFullYear(), month = date.getMonth(), day = date.getDate();
    const totalDays = daysInMonth(year, month);
    const remainingDays = totalDays - day + 1;

    const slabs = PRICING[form.tenure][form.plan];
    const { total: monthlyTotal, breakdown } = calcTiered(d, slabs);

    const discountPct = form.discountType === "percent"
      ? (parseFloat(form.discountValue) || 0)
      : ((parseFloat(form.discountValue) || 0) / monthlyTotal) * 100;
    const discountAmt = form.discountType === "percent"
      ? monthlyTotal * (parseFloat(form.discountValue) || 0) / 100
      : Math.min(parseFloat(form.discountValue) || 0, monthlyTotal);
    const discountedMonthly = monthlyTotal - discountAmt;
    const proratedAmount = (discountedMonthly / totalDays) * remainingDays;
    const proratedNoDiscount = (monthlyTotal / totalDays) * remainingDays;

    const nextMonth = month === 11 ? 0 : month + 1;
    const nextYear = month === 11 ? year + 1 : year;
    const nextBillingDate = new Date(nextYear, nextMonth, 1).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

    setResult({
      monthlyTotal, breakdown, discountedMonthly, discountAmt, discountPct,
      proratedAmount, proratedNoDiscount,
      remainingDays, totalDays, day,
      nextBillingDate,
      monthName: date.toLocaleString("default", { month: "long" }),
      year, isAnnual: form.tenure === "annual",
    });
    setApplied({ ...form });
    setDirty(false);
  }, [form]);

  const s = { fontFamily: "'Inter', -apple-system, sans-serif", color: C.white };

  return (
    <div style={{ ...s, background: C.bg, minHeight: "100vh", padding: "32px 16px" }}>
      <div style={{ maxWidth: 620, margin: "0 auto" }}>

        {/* Header */}
        <div style={{ textAlign: "center", marginBottom: 32 }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 8, background: C.pink, borderRadius: 999, padding: "4px 14px", fontSize: 11, fontWeight: 800, letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: 14 }}>
            <span>⚡</span> SuperOps
          </div>
          <h1 style={{ fontSize: 28, fontWeight: 800, margin: "0 0 8px", letterSpacing: "-0.02em" }}>
            Proration Calculator
          </h1>
          <p style={{ color: C.neutral40, fontSize: 14, margin: 0 }}>
            Mid-month prorated billing · Calendar-based plans
          </p>
        </div>

        {/* Form Card */}
        <Card>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
            <div>
              <Label>Plan</Label>
              <Select value={form.plan} onChange={e => update("plan", e.target.value)}>
                <option value="superplus">Super Plus</option>
                <option value="primeplus">Prime Plus</option>
                <option value="prime">Prime</option>
              </Select>
            </div>
            <div>
              <Label>Billing Tenure</Label>
              <div style={{ display: "flex", background: C.surface, border: `1px solid ${C.border}`, borderRadius: 10, padding: 4, gap: 4 }}>
                <ToggleBtn active={form.tenure === "monthly"} onClick={() => update("tenure", "monthly")}>Monthly</ToggleBtn>
                <ToggleBtn active={form.tenure === "annual"} onClick={() => update("tenure", "annual")}>Annual</ToggleBtn>
              </div>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
            <div>
              <Label>Number of Devices</Label>
              <Input type="number" min="1" placeholder="e.g. 250" value={form.devices} onChange={e => update("devices", e.target.value)} />
            </div>
            <div>
              <Label>Deal / Start Date</Label>
              <Input type="date" value={form.startDate} onChange={e => update("startDate", e.target.value)}
                style={{ colorScheme: "dark" }} />
            </div>
          </div>

          <div>
            <Label>Flat Discount <span style={{ color: C.neutral60, textTransform: "none", fontWeight: 400 }}>(optional)</span></Label>
            <div style={{ display: "flex", gap: 10 }}>
              <div style={{ display: "flex", background: C.surface, border: `1px solid ${C.border}`, borderRadius: 10, padding: 4, gap: 4, flexShrink: 0 }}>
                {[{ v: "percent", label: "%" }, { v: "flat", label: "$" }].map(opt => (
                  <ToggleBtn key={opt.v} active={form.discountType === opt.v}
                    onClick={() => { update("discountType", opt.v); update("discountValue", ""); }}>
                    {opt.label}
                  </ToggleBtn>
                ))}
              </div>
              <Input type="number" min="0" max={form.discountType === "percent" ? 100 : undefined}
                placeholder={form.discountType === "percent" ? "e.g. 10" : "e.g. 500"}
                value={form.discountValue} onChange={e => update("discountValue", e.target.value)} />
            </div>
          </div>

          {error && (
            <div style={{ marginTop: 12, background: "#FF005520", border: `1px solid ${C.pink}`, borderRadius: 10, padding: "10px 14px", fontSize: 13, color: "#FF6688" }}>
              {error}
            </div>
          )}

          <ApplyBtn onClick={calculate} dirty={dirty} />
        </Card>

        {/* Results */}
        {result && applied && (
          <>
            {/* Hero result */}
            <div style={{
              background: `linear-gradient(135deg, ${C.pinkDark} 0%, ${C.pink} 60%, #FF4488 100%)`,
              borderRadius: 16, padding: "28px 24px", marginBottom: 16,
              boxShadow: `0 8px 40px ${C.pink}40`,
            }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 24 }}>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", opacity: 0.8, marginBottom: 6 }}>
                    Prorated Amount Due Now
                  </div>
                  <div style={{ fontSize: 42, fontWeight: 900, letterSpacing: "-0.03em", lineHeight: 1 }}>
                    ${fmt(result.proratedAmount)}
                  </div>
                  <div style={{ fontSize: 13, opacity: 0.8, marginTop: 8 }}>
                    {result.remainingDays} of {result.totalDays} days in {result.monthName} {result.year}
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", opacity: 0.8, marginBottom: 6 }}>
                    Next Billing Date
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 700 }}>{result.nextBillingDate}</div>
                  <div style={{ fontSize: 12, opacity: 0.7, marginTop: 4 }}>
                    {PLAN_LABELS[applied.plan]} · {applied.tenure === "monthly" ? "Monthly" : "Annual"}
                  </div>
                </div>
              </div>

              <div style={{ borderTop: "1px solid rgba(255,255,255,0.2)", paddingTop: 20, display: "grid", gridTemplateColumns: result.isAnnual ? "1fr 1fr" : "1fr", gap: 16 }}>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", opacity: 0.75, marginBottom: 4 }}>
                    Full Monthly{result.discountAmt > 0 ? " (after discount)" : ""}
                  </div>
                  <div style={{ fontSize: 22, fontWeight: 800 }}>${fmt(result.discountedMonthly)}</div>
                  {result.discountAmt > 0 && (
                    <div style={{ fontSize: 12, opacity: 0.6, textDecoration: "line-through" }}>${fmt(result.monthlyTotal)}</div>
                  )}
                </div>
                {result.isAnnual && (
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", opacity: 0.75, marginBottom: 4 }}>
                      Annual Total (from 1st)
                    </div>
                    <div style={{ fontSize: 22, fontWeight: 800 }}>${fmt(result.discountedMonthly * 12)}</div>
                    {result.discountAmt > 0 && (
                      <div style={{ fontSize: 12, opacity: 0.6, textDecoration: "line-through" }}>${fmt(result.monthlyTotal * 12)}</div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Savings badge */}
            {result.discountAmt > 0 && (
              <div style={{
                background: "#65CB9A18", border: `1px solid ${C.sage}55`,
                borderRadius: 12, padding: "14px 18px", marginBottom: 16,
                display: "flex", alignItems: "center", gap: 12, fontSize: 13,
              }}>
                <span style={{ fontSize: 20 }}>🏷️</span>
                <span style={{ color: C.sage }}>
                  <strong>{applied.discountType === "percent" ? `${applied.discountValue}%` : `$${fmt(result.discountAmt)}`} discount applied</strong>
                  {" — "}saves <strong>${fmt(result.discountAmt)}/month</strong>
                  {" "}(prorated savings: <strong>${fmt(result.proratedNoDiscount - result.proratedAmount)}</strong>)
                </span>
              </div>
            )}

            {/* Formula */}
            <div style={{
              background: "#F9D24B12", border: `1px solid ${C.sun}40`,
              borderRadius: 12, padding: "14px 18px", marginBottom: 16,
              fontSize: 13, color: C.sun, display: "flex", gap: 10, alignItems: "center",
            }}>
              <span style={{ fontSize: 16 }}>📐</span>
              <span>
                <strong>Formula: </strong>
                (${fmt(result.discountedMonthly)} ÷ {result.totalDays} days) × {result.remainingDays} days
                {" = "}
                <strong>${fmt(result.proratedAmount)}</strong>
              </span>
            </div>

            {/* Tier Breakdown */}
            <Card style={{ marginBottom: 0 }}>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: C.neutral40, marginBottom: 16 }}>
                Tier Breakdown — {PLAN_LABELS[applied.plan]} · {parseInt(form.devices).toLocaleString()} devices
              </div>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr style={{ borderBottom: `1px solid ${C.border}` }}>
                    {["Device Range", "Count", "Rate/Device", "Amount"].map((h, i) => (
                      <th key={h} style={{
                        padding: "0 0 10px", color: C.neutral60, fontWeight: 600, fontSize: 11,
                        textAlign: i === 0 ? "left" : i === 3 ? "right" : "center",
                        letterSpacing: "0.06em", textTransform: "uppercase",
                      }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.breakdown.map((row, i) => (
                    <tr key={i} style={{ borderBottom: `1px solid ${C.border}` }}>
                      <td style={{ padding: "12px 0", color: C.neutral40 }}>
                        Devices {row.from.toLocaleString()}–{row.to.toLocaleString()}
                      </td>
                      <td style={{ padding: "12px 0", textAlign: "center", color: C.white, fontWeight: 600 }}>
                        {row.count.toLocaleString()}
                      </td>
                      <td style={{ padding: "12px 0", textAlign: "center", color: C.aqua, fontWeight: 600 }}>
                        ${row.rate.toFixed(2)}
                      </td>
                      <td style={{ padding: "12px 0", textAlign: "right", color: C.white, fontWeight: 700 }}>
                        ${fmt(row.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={3} style={{ paddingTop: 14, color: C.neutral40, fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                      Total Monthly (before discount)
                    </td>
                    <td style={{ paddingTop: 14, textAlign: "right", color: C.white, fontWeight: 900, fontSize: 18 }}>
                      ${fmt(result.monthlyTotal)}
                    </td>
                  </tr>
                  {result.discountAmt > 0 && (
                    <tr>
                      <td colSpan={3} style={{ paddingTop: 6, color: C.sage, fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                        After {applied.discountType === "percent" ? `${applied.discountValue}%` : `$${fmt(result.discountAmt)}`} Discount
                      </td>
                      <td style={{ paddingTop: 6, textAlign: "right", color: C.sage, fontWeight: 900, fontSize: 18 }}>
                        ${fmt(result.discountedMonthly)}
                      </td>
                    </tr>
                  )}
                </tfoot>
              </table>
            </Card>
          </>
        )}

        <div style={{ textAlign: "center", marginTop: 24, color: C.neutral60, fontSize: 12 }}>
          SuperOps · Calendar Billing · Prorated on deal date inclusive
        </div>
      </div>
    </div>
  );
}
