import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { API_URL } from '../../core/api';
export const categories = ['FOOD', 'GROCERIES', 'TRAVEL', 'RENT', 'UTILITIES', 'ENTERTAINMENT', 'OTHER'] as const;
export type Category = typeof categories[number];
export type SplitMethod = 'EQUAL' | 'EXACT' | 'PERCENTAGE' | 'WEIGHTED';
export interface ExpenseSummary {
  id: number; groupId: number; groupName: string; description: string; category: Category;
  total: string; currency: string; expenseDate: string; payerId: number; payerName: string;
  creatorId: number; creatorName: string; createdAt: string;
  version?: number; voided?: boolean; splitMethod?: SplitMethod;
}
export interface Share { userId: number; name: string; amount: string; value?: string | null; }
export interface ExpenseDetail { expense: ExpenseSummary; shares: Share[]; canEdit?: boolean; }
export interface Revision { version: number; action: string; actorId: number; actorName: string; reason: string; occurredAt: string; snapshot: ExpenseDetail; }
export interface RevisionPage { items: Revision[]; page: number; size: number; totalItems: number; totalPages: number; }
export interface ExpensePage { items: ExpenseSummary[]; page: number; size: number; totalItems: number; totalPages: number; }
export interface ExpenseRequest {
  requestId: string; description: string; category: Category; total: string; currency: string;
  expenseDate: string; payerId: number; participantIds: number[];
  splitMethod?: SplitMethod; splitValues?: { userId: number; value: string }[];
}
@Injectable({ providedIn: 'root' })
export class ExpensesApi {
  private readonly http = inject(HttpClient);
  private readonly options = { timeout: 15000 };
  create(groupId: number, request: ExpenseRequest) { return this.http.post<ExpenseDetail>(API_URL + `/groups/${groupId}/expenses`, request, this.options); }
  list(groupId: number, page = 0) { return this.http.get<ExpensePage>(API_URL + `/groups/${groupId}/expenses`, { ...this.options, params: { page, size: 10 } }); }
  detail(id: number) { return this.http.get<ExpenseDetail>(API_URL + `/expenses/${id}`, this.options); }
  edit(id: number, expense: ExpenseRequest, expectedVersion: number, reason: string) { return this.http.put<ExpenseDetail>(API_URL + `/expenses/${id}`, { expense, expectedVersion, reason }, this.options); }
  void(id: number, requestId: string, expectedVersion: number, reason: string) { return this.http.post<ExpenseDetail>(API_URL + `/expenses/${id}/void`, { requestId, expectedVersion, reason }, this.options); }
  history(id: number, page = 0) { return this.http.get<RevisionPage>(API_URL + `/expenses/${id}/revisions`, { ...this.options, params: { page, size: 10 } }); }
}
