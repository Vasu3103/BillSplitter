import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { API_URL } from '../../core/api';
import { ExpenseSummary } from './expenses-api';
export interface MemberBalance { userId: number; name: string; status: string; paid: string; allocated: string; balance: string; repaymentSent?: string; repaymentReceived?: string; }
export interface GroupBalances { groupId: number; groupName: string; currency: string; archived: boolean; members: MemberBalance[]; totalBalance: string; }
export interface Contribution { expense: ExpenseSummary; paid: string; allocated: string; change: string; }
export interface Explanation { groupId: number; groupName: string; currency: string; member: MemberBalance; items: Contribution[]; page: number; size: number; totalItems: number; totalPages: number; }
export interface AccountGroup { groupId: number; groupName: string; currency: string; archived: boolean; paid: string; allocated: string; balance: string; }
export interface DashboardSummary { currencies: { currency: string; owed: string; receivable: string; net: string }[]; groups: AccountGroup[]; }
export function balanceLabel(balance: string): string { return balance.startsWith('-') ? 'Owes' : /^0(?:\.0+)?$/.test(balance) ? 'Settled up' : 'To receive'; }
export function absoluteMoney(balance: string): string { return balance.replace(/^-/, ''); }
@Injectable({ providedIn: 'root' })
export class BalancesApi {
  private readonly http = inject(HttpClient);
  private readonly options = { timeout: 15000 };
  group(id: number) { return this.http.get<GroupBalances>(API_URL + `/groups/${id}/balances`, this.options); }
  explain(id: number, userId: number, page = 0) { return this.http.get<Explanation>(API_URL + `/groups/${id}/balances/${userId}/entries`, { ...this.options, params: { page, size: 10 } }); }
  dashboard() { return this.http.get<DashboardSummary>(API_URL + '/dashboard/summary', this.options); }
}
