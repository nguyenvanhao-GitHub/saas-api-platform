import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, MemberRole, Team, TeamInviteDto, TeamMember } from '../models';

@Injectable({
  providedIn: 'root',
})
export class TeamService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiBaseUrl}/teams`;

  getTeam(): Observable<ApiResponse<Team>> {
    return this.http.get<ApiResponse<Team>>(this.apiUrl);
  }

  /** For an address that was invited before, this sends the email again. */
  inviteMember(dto: TeamInviteDto): Observable<ApiResponse<TeamMember>> {
    return this.http.post<ApiResponse<TeamMember>>(`${this.apiUrl}/invite`, dto);
  }

  updateMemberRole(memberId: string, role: MemberRole): Observable<ApiResponse<TeamMember>> {
    return this.http.patch<ApiResponse<TeamMember>>(`${this.apiUrl}/members/${memberId}/role`, {
      role,
    });
  }

  removeMember(memberId: string): Observable<ApiResponse<null>> {
    return this.http.delete<ApiResponse<null>>(`${this.apiUrl}/members/${memberId}`);
  }

  /** Afterwards the session names a role the user no longer has: refresh it. */
  transferOwnership(memberId: string): Observable<ApiResponse<null>> {
    return this.http.post<ApiResponse<null>>(`${this.apiUrl}/transfer-ownership`, { memberId });
  }

  /** Afterwards the session names an organization the user is no longer in: refresh it. */
  leave(): Observable<ApiResponse<null>> {
    return this.http.post<ApiResponse<null>>(`${this.apiUrl}/leave`, {});
  }
}
