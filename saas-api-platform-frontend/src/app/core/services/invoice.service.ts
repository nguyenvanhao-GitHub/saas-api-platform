import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiResponse, Invoice, PageResponse, VietQrResponse } from '../models';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root',
})
export class InvoiceService {
  private readonly apiUrl = `${environment.apiBaseUrl}/invoices`;
  private readonly paymentsUrl = `${environment.apiBaseUrl}/payments`;

  constructor(private http: HttpClient) {}

  getMyInvoices(): Observable<ApiResponse<Invoice[]>> {
    return this.http.get<ApiResponse<Invoice[]>>(`${this.apiUrl}/me`);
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
  ): Observable<ApiResponse<PageResponse<Invoice>>> {
    return this.http.get<ApiResponse<PageResponse<Invoice>>>(
      `${this.apiUrl}/admin?page=${page}&size=${size}`,
    );
  }
}
