import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, Quote, QuoteRequest } from '../models';

@Injectable({ providedIn: 'root' })
export class BillingEngineService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiBaseUrl}/billing`;

  calculateQuote(payload: QuoteRequest): Observable<ApiResponse<Quote>> {
    return this.http.post<ApiResponse<Quote>>(`${this.apiUrl}/quote`, payload);
  }
}
