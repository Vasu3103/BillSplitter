import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { API_URL } from '../../core/api';
export interface Settlement {
  id: number; groupId: number; senderId: number; senderName: string; recipientId: number; recipientName: string;
  amount: string; currency: string; settlementDate: string; status: 'PENDING' | 'CONFIRMED' | 'REJECTED'; createdAt: string; respondedAt: string | null;
}
export interface SettlementRequest { requestId: string; recipientId: number; amount: string; currency: string; settlementDate: string; }
export interface SettlementPage { items: Settlement[]; page: number; size: number; totalItems: number; totalPages: number; }
export interface Transfer { senderId: number; senderName: string; recipientId: number; recipientName: string; amount: string; }
export interface Suggestions { groupId: number; currency: string; transfers: Transfer[]; pendingAmount: string; pendingCount: number; }
export interface RepaymentExplanation { items: { settlement: Settlement; change: string }[]; page: number; size: number; totalItems: number; totalPages: number; }
export interface ActivityEvent { type: 'EXPENSE_CREATED' | 'EXPENSE_EDITED' | 'EXPENSE_VOIDED' | 'SETTLEMENT_RECORDED' | 'SETTLEMENT_CONFIRMED' | 'SETTLEMENT_REJECTED'; expenseId: number | null; settlementId: number | null; description: string; actorName: string; otherName: string; amount: string; currency: string; occurredAt: string; }
export interface ActivityFilters { memberId?: string; category?: string; from?: string; to?: string; type?: string; }
export interface ActivityPageData { items: ActivityEvent[]; page: number; size: number; totalItems: number; totalPages: number; }
@Injectable({ providedIn: 'root' })
export class SettlementsApi {
  private readonly http = inject(HttpClient);
  private readonly options = { timeout: 15000 };
  list(id: number, page = 0) { return this.http.get<SettlementPage>(API_URL + `/groups/${id}/settlements`, { ...this.options, params: { page, size: 10 } }); }
  create(id: number, request: SettlementRequest) { return this.http.post<Settlement>(API_URL + `/groups/${id}/settlements`, request, this.options); }
  detail(id: number) { return this.http.get<Settlement>(API_URL + `/settlements/${id}`, this.options); }
  respond(id: number, confirm: boolean) { return this.http.post<Settlement>(API_URL + `/settlements/${id}/${confirm ? 'confirm' : 'reject'}`, {}, this.options); }
  suggestions(id: number) { return this.http.get<Suggestions>(API_URL + `/groups/${id}/settlement-suggestions`, this.options); }
  explain(id: number, userId: number, page = 0) { return this.http.get<RepaymentExplanation>(API_URL + `/groups/${id}/balances/${userId}/repayments`, { ...this.options, params: { page, size: 10 } }); }
  activity(id: number, page = 0, filters: ActivityFilters = {}) { return this.http.get<ActivityPageData>(API_URL + `/groups/${id}/activity`, { ...this.options, params: { page, size: 10, ...filters } }); }
}
