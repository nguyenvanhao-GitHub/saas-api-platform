import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AdminInvoice, ApiResponse, Invoice, PageResponse, VietQrResponse } from '../models';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root',
})
export class InvoiceService {
  private http = inject(HttpClient);

  private readonly apiUrl = `${environment.apiBaseUrl}/invoices`;
  private readonly paymentsUrl = `${environment.apiBaseUrl}/payments`;

  sandbox() {
    return this.http.get<ApiResponse<{ enabled: boolean }>>(this.paymentsUrl + '/sandbox');
  }

  getMyInvoices(page: number, size: number): Observable<ApiResponse<PageResponse<Invoice>>> {
    return this.http.get<ApiResponse<PageResponse<Invoice>>>(`${this.apiUrl}/me`, {
      params: { page, size },
    });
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
    return this.http.get(`${this.apiUrl}/${invoiceId}/pdf`, {
      responseType: 'blob',
    });
  }

  exportInvoicesCsv(): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/export/csv`, {
      responseType: 'blob',
    });
  }

  getAllInvoices(
    page: number = 0,
    size: number = 10,
    status = '',
  ): Observable<ApiResponse<PageResponse<AdminInvoice>>> {
    return this.http.get<ApiResponse<PageResponse<AdminInvoice>>>(`${this.apiUrl}/admin`, {
      params: { page, size, ...(status ? { status } : {}) },
    });
  }
}
