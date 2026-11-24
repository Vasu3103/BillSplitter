import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { API_URL } from '../../core/api';

export interface GroupSummary {
  id: number; name: string; description: string; currency: string; archived: boolean;
  ownerId: number; role: 'OWNER' | 'MEMBER'; memberCount: number; createdAt: string;
}
export interface GroupMember {
  userId: number; name: string; email: string; role: 'OWNER' | 'MEMBER';
  status: 'ACTIVE' | 'LEFT' | 'REMOVED'; joinedAt: string;
}
export interface GroupInvitation {
  id: number; groupId: number; groupName: string; currency: string;
  inviterName: string; inviteeEmail: string;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'CANCELLED'; createdAt: string;
}
export interface GroupDetail { group: GroupSummary; members: GroupMember[]; pendingInvitations: GroupInvitation[]; }
export interface GroupRequest { name: string; description: string; }

@Injectable({ providedIn: 'root' })
export class GroupsApi {
  private readonly http = inject(HttpClient);
  private readonly options = { timeout: 15000 };
  list() { return this.http.get<GroupSummary[]>(API_URL + '/groups', this.options); }
  detail(id: number) { return this.http.get<GroupDetail>(API_URL + '/groups/' + id, this.options); }
  create(request: GroupRequest) { return this.http.post<GroupDetail>(API_URL + '/groups', request, this.options); }
  update(id: number, request: GroupRequest) { return this.http.put<GroupDetail>(API_URL + '/groups/' + id, request, this.options); }
  archive(id: number) { return this.http.post<GroupDetail>(API_URL + `/groups/${id}/archive`, {}, this.options); }
  invitations() { return this.http.get<GroupInvitation[]>(API_URL + '/invitations', this.options); }
  invite(id: number, email: string) { return this.http.post<GroupInvitation>(API_URL + `/groups/${id}/invitations`, { email }, this.options); }
  respond(id: number, accept: boolean) { return this.http.post<GroupInvitation>(API_URL + `/invitations/${id}/${accept ? 'accept' : 'decline'}`, {}, this.options); }
  leave(id: number) { return this.http.post<void>(API_URL + `/groups/${id}/leave`, {}, this.options); }
  remove(id: number, userId: number) { return this.http.delete<void>(API_URL + `/groups/${id}/members/${userId}`, this.options); }
  transfer(id: number, userId: number) { return this.http.put<GroupDetail>(API_URL + `/groups/${id}/owner`, { userId }, this.options); }
}
