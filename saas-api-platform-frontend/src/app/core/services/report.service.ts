import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AdminDashboard, ApiResponse, DeveloperDashboard } from '../models';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root',
})
export class ReportService {
  private http = inject(HttpClient);

  private readonly apiUrl = `${environment.apiBaseUrl}/reports`;

  getAdminDashboard(): Observable<ApiResponse<AdminDashboard>> {
    return this.http.get<ApiResponse<AdminDashboard>>(`${this.apiUrl}/admin/dashboard`);
  }

  getDeveloperDashboard(): Observable<ApiResponse<DeveloperDashboard>> {
    return this.http.get<ApiResponse<DeveloperDashboard>>(`${this.apiUrl}/developer/dashboard`);
  }
}
