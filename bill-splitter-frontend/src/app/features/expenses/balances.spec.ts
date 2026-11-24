import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { AuthService } from '../../services/auth';
import { Dashboard } from '../dashboard/dashboard';
import { GroupBalancesPage } from './group-balances-page';
import { BalancesApi, DashboardSummary, GroupBalances, Explanation, balanceLabel } from './balances-api';
import { SettlementsApi } from '../settlements/settlements-api';

const group: GroupBalances = { groupId: 7, groupName: 'Trip', currency: 'INR', archived: false, totalBalance: '0.00',
  members: [{ userId: 1, name: 'Alice', status: 'ACTIVE', paid: '900.00', allocated: '300.00', balance: '600.00' },
    { userId: 2, name: 'Bob', status: 'ACTIVE', paid: '0.00', allocated: '300.00', balance: '-300.00' },
    { userId: 3, name: 'Cara', status: 'LEFT', paid: '0.00', allocated: '0.00', balance: '0.00' }] };
const explanation: Explanation = { groupId: 7, groupName: 'Trip', currency: 'INR', member: group.members[1], page: 0, size: 10, totalItems: 11, totalPages: 2,
  items: [{ expense: { id: 4, groupId: 7, groupName: 'Trip', description: 'Dinner', category: 'FOOD', total: '900.00', currency: 'INR', expenseDate: '2026-10-06', payerId: 1, payerName: 'Alice', creatorId: 1, creatorName: 'Alice', createdAt: '' },
    paid: '0.00', allocated: '300.00', change: '-300.00' }] };
const summary: DashboardSummary = { currencies: [{ currency: 'INR', owed: '500.00', receivable: '600.00', net: '100.00' }],
  groups: [{ groupId: 7, groupName: 'Trip', currency: 'INR', archived: true, paid: '900.00', allocated: '300.00', balance: '600.00' },
    { groupId: 9, groupName: 'Home', currency: 'INR', archived: false, paid: '0.00', allocated: '500.00', balance: '-500.00' }] };
describe('Balances and dashboard', () => {
  const api = { group: vi.fn(), explain: vi.fn(), dashboard: vi.fn() };
  beforeEach(() => {
    Object.values(api).forEach(fn => fn.mockReset()); api.group.mockReturnValue(of(group)); api.explain.mockReturnValue(of(explanation)); api.dashboard.mockReturnValue(of(summary));
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: BalancesApi, useValue: api }, { provide: SettlementsApi, useValue: { explain: () => of({ items: [], totalItems: 0, page: 0, totalPages: 0, size: 10 }) } },
      { provide: AuthService, useValue: { profile: signal({ id: 2, name: 'Bob', email: '' }) } },
      { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: '7' })), queryParamMap: of(convertToParamMap({})) } }
    ] });
  });
  it('labels positive, negative and zero balances clearly', () => {
    expect(balanceLabel('600.00')).toBe('To receive'); expect(balanceLabel('-300.00')).toBe('Owes'); expect(balanceLabel('0.00')).toBe('Settled up');
  });
  it('shows every member and opens the current account explanation with expense links', async () => {
    const f = TestBed.createComponent(GroupBalancesPage); f.detectChanges();
    await f.whenStable(); f.detectChanges();
    expect(f.nativeElement.querySelector('#balance-member').selectedOptions[0].textContent).toBe('Bob');
    expect(api.explain).toHaveBeenCalledWith(7, 2, 0);
    expect(f.nativeElement.querySelectorAll('.balance-list li').length).toBe(3);
    expect(f.nativeElement.textContent).toContain('To receive'); expect(f.nativeElement.textContent).toContain('Owes'); expect(f.nativeElement.textContent).toContain('Past member');
    expect(f.nativeElement.querySelector('.entry-list a').getAttribute('href')).toBe('/expenses/4');
  });
  it('preserves member selection in paginated URLs and resets the page when choosing another member', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const f = TestBed.createComponent(GroupBalancesPage); f.detectChanges();
    f.componentInstance.changePage(1); expect(navigate).toHaveBeenCalledWith(['/groups', 7, 'balances'], { queryParams: { userId: 2, page: 1 } });
    f.componentInstance.choose(1); expect(navigate).toHaveBeenCalledWith(['/groups', 7, 'balances'], { queryParams: { userId: 1, page: 0 } });
  });
  it('shows loading, denies access without leaking balances, and retries', () => {
    const response = new Subject<GroupBalances>(); api.group.mockReturnValue(response);
    const f = TestBed.createComponent(GroupBalancesPage); f.detectChanges(); expect(f.nativeElement.textContent).toContain('Loading balances');
    response.error(new HttpErrorResponse({ status: 404, error: { message: 'Group not found' } })); f.detectChanges();
    expect(f.nativeElement.textContent).toContain('Group not found'); expect(f.nativeElement.textContent).not.toContain('Alice'); expect(api.explain).not.toHaveBeenCalled();
    api.group.mockReturnValue(of(group)); f.nativeElement.querySelector('app-state-panel button').click(); f.detectChanges(); expect(f.nativeElement.textContent).toContain('Alice');
  });
  it('shows an explanation error independently and supports an empty contribution history', () => {
    api.explain.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    const f = TestBed.createComponent(GroupBalancesPage); f.detectChanges(); expect(f.nativeElement.textContent).toContain('Cannot reach'); expect(f.nativeElement.textContent).toContain('Alice');
    api.explain.mockReturnValue(of({ ...explanation, items: [], totalItems: 0, totalPages: 0 }));
    f.componentInstance.loadEntries(); f.detectChanges(); expect(f.nativeElement.textContent).toContain('No bills contribute yet');
  });
  it('keeps amounts owed and receivable visible separately, includes archived groups, and links to balances', () => {
    const f = TestBed.createComponent(Dashboard); f.detectChanges();
    const cards = f.nativeElement.querySelectorAll('.summary-grid .card');
    expect(cards[0].textContent).toContain('500.00'); expect(cards[1].textContent).toContain('600.00'); expect(cards[2].textContent).toContain('100.00');
    expect(f.nativeElement.textContent).toContain('Archived'); expect(f.nativeElement.querySelector('.balance-list a').getAttribute('href')).toBe('/groups/7/balances');
  });
  it('shows a retryable dashboard error and a useful empty account state', () => {
    api.dashboard.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    const f = TestBed.createComponent(Dashboard); f.detectChanges(); expect(f.nativeElement.textContent).toContain('Cannot reach');
    api.dashboard.mockReturnValue(of({ currencies: [], groups: [] })); f.nativeElement.querySelector('app-state-panel button').click(); f.detectChanges();
    expect(f.nativeElement.textContent).toContain('Start with a group'); expect(f.nativeElement.querySelector('.summary-grid')).toBeNull();
  });
});
