import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  AdminInvoice,
  AdminPayment,
  ApiResponse,
  BillingOptions,
  DailyUsage,
  Invoice,
  InvoiceEstimate,
  PageResponse,
  ResolvePaymentDto,
  VietQrResponse,
} from '../models';

@Injectable({ providedIn: 'root' })
export class InvoiceService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiBaseUrl}/invoices`;
  private readonly paymentsUrl = `${environment.apiBaseUrl}/payments`;

  options(): Observable<ApiResponse<BillingOptions>> {
    return this.http.get<ApiResponse<BillingOptions>>(`${this.paymentsUrl}/options`);
  }

  getMyInvoices(page: number, size: number): Observable<ApiResponse<PageResponse<Invoice>>> {
    return this.http.get<ApiResponse<PageResponse<Invoice>>>(`${this.apiUrl}/me`, {
      params: { page, size },
    });
  }

  /** The invoice of the running month so far. */
  estimate(): Observable<ApiResponse<InvoiceEstimate>> {
    return this.http.get<ApiResponse<InvoiceEstimate>>(`${this.apiUrl}/estimate`);
  }

  dailyUsage(): Observable<ApiResponse<DailyUsage[]>> {
    return this.http.get<ApiResponse<DailyUsage[]>>(`${this.apiUrl}/usage/daily`);
  }

  generateInvoice(): Observable<ApiResponse<Invoice>> {
    return this.http.post<ApiResponse<Invoice>>(`${this.apiUrl}/generate`, {});
  }

  getVietQr(invoiceId: string): Observable<ApiResponse<VietQrResponse>> {
    return this.http.get<ApiResponse<VietQrResponse>>(`${this.paymentsUrl}/vietqr/${invoiceId}`);
  }

  /** Sandbox only: the backend runs the same settlement path a signed bank webhook uses. */
  simulateVietQrTransfer(invoiceId: string): Observable<ApiResponse<unknown>> {
    return this.http.post<ApiResponse<unknown>>(
      `${this.paymentsUrl}/sandbox/vietqr/${invoiceId}/simulate`,
      {},
    );
  }

  downloadInvoicePdf(invoiceId: string): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/${invoiceId}/pdf`, { responseType: 'blob' });
  }

  exportInvoicesCsv(): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/export/csv`, { responseType: 'blob' });
  }

  // ---- Platform administrators ----------------------------------------------

  getAllInvoices(
    page: number,
    size: number,
    status = '',
    search = '',
  ): Observable<ApiResponse<PageResponse<AdminInvoice>>> {
    return this.http.get<ApiResponse<PageResponse<AdminInvoice>>>(`${this.apiUrl}/admin`, {
      params: { page, size, ...(status ? { status } : {}), ...(search ? { search } : {}) },
    });
  }

  cancelInvoice(id: string, reason: string): Observable<ApiResponse<AdminInvoice>> {
    return this.http.post<ApiResponse<AdminInvoice>>(`${this.apiUrl}/${id}/cancel`, { reason });
  }

  /** Bank transfers; 'OPEN' are those that a person must look at. */
  getPayments(
    page: number,
    size: number,
    view: 'OPEN' | 'ALL',
  ): Observable<ApiResponse<PageResponse<AdminPayment>>> {
    return this.http.get<ApiResponse<PageResponse<AdminPayment>>>(`${this.paymentsUrl}/admin`, {
      params: { page, size, view },
    });
  }

  resolvePayment(id: string, decision: ResolvePaymentDto): Observable<ApiResponse<AdminPayment>> {
    return this.http.post<ApiResponse<AdminPayment>>(
      `${this.paymentsUrl}/admin/${id}/resolve`,
      decision,
    );
  }
}
