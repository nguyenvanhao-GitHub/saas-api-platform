import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiResponse, Coupon, CouponCheck, CreateCouponDto } from '../models';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root',
})
export class CouponService {
  private http = inject(HttpClient);

  private readonly apiUrl = `${environment.apiBaseUrl}/coupons`;

  getAllCoupons(): Observable<ApiResponse<Coupon[]>> {
    return this.http.get<ApiResponse<Coupon[]>>(this.apiUrl);
  }

  validateCoupon(code: string, originalPrice: number): Observable<ApiResponse<CouponCheck>> {
    return this.http.post<ApiResponse<CouponCheck>>(`${this.apiUrl}/validate`, {
      code,
      originalPrice,
    });
  }

  createCoupon(data: CreateCouponDto): Observable<ApiResponse<Coupon>> {
    return this.http.post<ApiResponse<Coupon>>(this.apiUrl, data);
  }

  deleteCoupon(id: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }
}
