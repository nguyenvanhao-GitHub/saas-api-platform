import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  BillingEngineService,
  BillingQuoteResult,
} from '../../../core/services/billing-engine.service';

@Component({
  selector: 'app-billing-calculator',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="space-y-6">
      <div>
        <h1 class="text-2xl font-bold text-white tracking-tight">
          Tiered Billing &amp; VietQR Calculator
        </h1>
        <p class="text-sm text-slate-400 mt-1">
          Powered by NestJS Strategy Pricing Engine (FIXED / METERED / TIERED + Coupons + 10% VAT +
          VND)
        </p>
      </div>

      <div class="bg-slate-900/80 border border-slate-800 rounded-2xl p-5">
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <label class="block text-xs text-slate-400">
            Plan Strategy
            <select
              [(ngModel)]="planType"
              (change)="recalculate()"
              class="mt-1 w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
            >
              <option value="FIXED">FIXED</option>
              <option value="METERED">METERED</option>
              <option value="TIERED">TIERED (Volume Discount)</option>
            </select>
          </label>
          <label class="block text-xs text-slate-400">
            Base Price (USD)
            <input
              type="number"
              min="0"
              [(ngModel)]="basePriceUsd"
              (input)="recalculate()"
              class="mt-1 w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
            />
          </label>
          <label class="block text-xs text-slate-400">
            Monthly API Calls
            <input
              type="number"
              min="0"
              step="1000"
              [(ngModel)]="requestsUsed"
              (input)="recalculate()"
              class="mt-1 w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
            />
          </label>
          <label class="block text-xs text-slate-400">
            Coupon Code (optional)
            <input
              type="text"
              [(ngModel)]="couponCode"
              (change)="recalculate()"
              placeholder="e.g. WELCOME50"
              class="mt-1 w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white uppercase"
            />
          </label>
        </div>
        <button
          (click)="recalculate()"
          class="mt-4 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold"
        >
          Calculate Live Quote
        </button>
      </div>

      <div *ngIf="quote() as q" class="space-y-4">
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div class="bg-slate-900/80 border border-slate-800 rounded-xl p-4">
            <div class="text-xs text-slate-400">Base + Overage</div>
            <div class="text-xl font-bold text-white mt-1">
              \${{ q.subtotalUsd | number: '1.2-2' }}
            </div>
          </div>
          <div class="bg-slate-900/80 border border-slate-800 rounded-xl p-4">
            <div class="text-xs text-slate-400">Coupon Discount</div>
            <div class="text-xl font-bold text-amber-400 mt-1">
              -\${{ q.discountUsd | number: '1.2-2' }}
            </div>
          </div>
          <div class="bg-slate-900/80 border border-slate-800 rounded-xl p-4">
            <div class="text-xs text-slate-400">VAT (10%)</div>
            <div class="text-xl font-bold text-slate-200 mt-1">
              +\${{ q.vatUsd | number: '1.2-2' }}
            </div>
          </div>
          <div class="bg-slate-900/80 border border-emerald-500/30 rounded-xl p-4">
            <div class="text-xs text-emerald-400">Final Settlement</div>
            <div class="text-xl font-bold text-emerald-300 mt-1">
              \${{ q.totalUsd | number: '1.2-2' }}
            </div>
            <div class="text-[11px] text-slate-400">≈ {{ q.totalVnd | number }} VND</div>
          </div>
        </div>

        <div class="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead class="bg-slate-950 text-slate-400">
              <tr>
                <th class="px-4 py-3">Tier</th>
                <th class="px-4 py-3">Calls</th>
                <th class="px-4 py-3">Unit Price</th>
                <th class="px-4 py-3 text-right">Amount (USD)</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800 text-slate-200">
              <tr *ngFor="let row of q.tierBreakdown">
                <td class="px-4 py-3 font-medium">{{ row.tier }}</td>
                <td class="px-4 py-3 font-mono">{{ row.calls | number }}</td>
                <td class="px-4 py-3 font-mono">\${{ row.unitPriceUsd }}</td>
                <td class="px-4 py-3 font-mono text-right">
                  \${{ row.amountUsd | number: '1.2-2' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `,
})
export class BillingCalculatorComponent implements OnInit {
  private billing = inject(BillingEngineService);

  planType: 'FIXED' | 'METERED' | 'TIERED' = 'TIERED';
  basePriceUsd = 49;
  requestsUsed = 15000;
  couponCode = 'WELCOME50';
  quote = signal<BillingQuoteResult | null>(null);

  ngOnInit() {
    this.recalculate();
  }

  recalculate() {
    this.billing
      .calculateQuote({
        planType: this.planType,
        basePriceUsd: Number(this.basePriceUsd) || 0,
        requestsUsed: Number(this.requestsUsed) || 0,
        couponCode: this.couponCode.trim() || undefined,
      })
      .subscribe({
        next: (res) => {
          if (res.data) this.quote.set(res.data);
        },
      });
  }
}
