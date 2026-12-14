import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models';

export interface BillingQuoteResult {
  planType: 'FIXED' | 'METERED' | 'TIERED';
  baseAmountUsd: number;
  overageAmountUsd: number;
  subtotalUsd: number;
  discountUsd: number;
  vatUsd: number;
  totalUsd: number;
  totalVnd: number;
  tierBreakdown: Array<{
    tier: string;
    calls: number;
    unitPriceUsd: number;
    amountUsd: number;
  }>;
}

@Injectable({ providedIn: 'root' })
export class BillingEngineService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiBaseUrl}/billing`;

  calculateQuote(payload: {
    planType: 'FIXED' | 'METERED' | 'TIERED';
    basePriceUsd: number;
    requestsUsed: number;
    couponCode?: string;
  }): Observable<ApiResponse<BillingQuoteResult>> {
    return this.http.post<ApiResponse<BillingQuoteResult>>(
      `${this.apiUrl}/quote`,
      payload,
    );
  }
}
