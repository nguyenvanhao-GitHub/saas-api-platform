'use client';

import { useMemo, useState } from 'react';

export function PricingCalculator() {
  const [planType, setPlanType] = useState<'FIXED' | 'METERED' | 'TIERED'>('TIERED');
  const [basePrice, setBasePrice] = useState<number>(49);
  const [requestsUsed, setRequestsUsed] = useState<number>(15000);
  const [discountPct, setDiscountPct] = useState<number>(10);

  const quote = useMemo(() => {
    let overage = 0;
    if (planType === 'METERED') {
      overage = Math.max(0, requestsUsed - 1000) * 0.005;
    } else if (planType === 'TIERED') {
      const t2 = Math.min(Math.max(0, requestsUsed - 1000), 9000);
      const t3 = Math.max(0, requestsUsed - 10000);
      overage = t2 * 0.005 + t3 * 0.003;
    }
    const subtotal = basePrice + overage;
    const discount = subtotal * (discountPct / 100);
    const taxable = Math.max(0, subtotal - discount);
    const vat = taxable * 0.1;
    const totalUsd = taxable + vat;
    const totalVnd = Math.round(totalUsd * 25450);

    return {
      overage: overage.toFixed(2),
      discount: discount.toFixed(2),
      vat: vat.toFixed(2),
      totalUsd: totalUsd.toFixed(2),
      totalVnd: totalVnd.toLocaleString('vi-VN'),
    };
  }, [planType, basePrice, requestsUsed, discountPct]);

  return (
    <div className="card" style={{ marginTop: 24 }}>
      <h2 style={{ marginTop: 0 }}>Interactive Tiered Billing Estimator</h2>
      <div className="grid">
        <label>
          Plan Strategy
          <select
            className="select"
            value={planType}
            onChange={(e) => setPlanType(e.target.value as any)}
          >
            <option value="FIXED">FIXED</option>
            <option value="METERED">METERED</option>
            <option value="TIERED">TIERED (Volume Discount)</option>
          </select>
        </label>
        <label>
          Base Price (USD)
          <input
            className="input"
            type="number"
            min={0}
            value={basePrice}
            onChange={(e) => setBasePrice(Number(e.target.value))}
          />
        </label>
        <label>
          Monthly API Requests
          <input
            className="input"
            type="number"
            min={0}
            step={1000}
            value={requestsUsed}
            onChange={(e) => setRequestsUsed(Number(e.target.value))}
          />
        </label>
        <label>
          Coupon Discount (%)
          <input
            className="input"
            type="number"
            min={0}
            max={100}
            value={discountPct}
            onChange={(e) => setDiscountPct(Number(e.target.value))}
          />
        </label>
      </div>

      <div className="grid" style={{ marginTop: 20 }}>
        <div className="card" style={{ background: '#0f172a' }}>
          <div style={{ color: '#94a3b8', fontSize: 12 }}>Overage (USD)</div>
          <div style={{ fontSize: 22, fontWeight: 700 }}>${quote.overage}</div>
        </div>
        <div className="card" style={{ background: '#0f172a' }}>
          <div style={{ color: '#94a3b8', fontSize: 12 }}>Discount / VAT (10%)</div>
          <div style={{ fontSize: 18, fontWeight: 700 }}>
            -${quote.discount} / +${quote.vat}
          </div>
        </div>
        <div className="card" style={{ background: '#0f172a' }}>
          <div style={{ color: '#38bdf8', fontSize: 12 }}>Estimated Total</div>
          <div style={{ fontSize: 22, fontWeight: 700, color: '#4ade80' }}>
            ${quote.totalUsd} USD
          </div>
          <div style={{ color: '#94a3b8', fontSize: 12 }}>
            ≈ {quote.totalVnd} VND (VietQR)
          </div>
        </div>
      </div>
    </div>
  );
}
