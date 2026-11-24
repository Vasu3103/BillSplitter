import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { AuthService } from '../../services/auth';
import { GroupsApi, GroupDetail } from '../groups/groups-api';
import { SettlementsApi, Settlement } from './settlements-api';
import { RepaymentsPage } from './repayments-page';
import { SettlementDetailPage } from './settlement-detail-page';
import { ActivityPage } from '../activity/activity-page';

const group: GroupDetail = { group: { id: 7, name: 'Trip', currency: 'INR', description: '', archived: false, role: 'MEMBER', ownerId: 1, memberCount: 2, createdAt: '' },
  members: [1, 2].map(id => ({ userId: id, name: id === 1 ? 'Alice' : 'Bob', email: '', role: id === 1 ? 'OWNER' : 'MEMBER', status: 'ACTIVE', joinedAt: '' })), pendingInvitations: [] };
const pending: Settlement = { id: 8, groupId: 7, senderId: 2, senderName: 'Bob', recipientId: 1, recipientName: 'Alice', amount: '300.00', currency: 'INR', settlementDate: '2026-10-06', status: 'PENDING', createdAt: '2026-10-06T10:00:00Z', respondedAt: null };
describe('Repayments and activity', () => {
  const api = { create: vi.fn(), list: vi.fn(), detail: vi.fn(), respond: vi.fn(), suggestions: vi.fn(), activity: vi.fn() };
  const groups = { detail: vi.fn(), list: vi.fn() };
  const profile = signal({ id: 2, name: 'Bob', email: '' });
  beforeEach(() => {
    Object.values(api).forEach(fn => fn.mockReset()); Object.values(groups).forEach(fn => fn.mockReset()); profile.set({ id: 2, name: 'Bob', email: '' });
    groups.detail.mockReturnValue(of(group)); groups.list.mockReturnValue(of([group.group])); api.detail.mockReturnValue(of(pending));
    api.list.mockReturnValue(of({ items: [pending], page: 0, size: 10, totalItems: 1, totalPages: 1 }));
    api.suggestions.mockReturnValue(of({ groupId: 7, currency: 'INR', transfers: [{ senderId: 2, senderName: 'Bob', recipientId: 1, recipientName: 'Alice', amount: '300.00' }], pendingAmount: '0.00', pendingCount: 0 }));
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: SettlementsApi, useValue: api }, { provide: GroupsApi, useValue: groups }, { provide: AuthService, useValue: { profile } },
      { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: '7' })), queryParamMap: of(convertToParamMap({ groupId: '7' })) } } ] });
  });
  function form() { const f = TestBed.createComponent(RepaymentsPage); f.detectChanges(); return f; }
  it('keeps activity filters in navigation and rejects reversed date ranges', () => {
    api.activity.mockReturnValue(of({items:[],page:0,size:10,totalItems:0,totalPages:0}));
    const navigate=vi.spyOn(TestBed.inject(Router),'navigate').mockResolvedValue(true);
    const f=TestBed.createComponent(ActivityPage); f.detectChanges(); const page=f.componentInstance;
    page.typeFilter='EXPENSE_EDITED'; page.categoryFilter='FOOD'; page.memberFilter='2'; page.fromFilter='2026-10-07'; page.toFilter='2026-10-06'; page.applyFilters(); expect(navigate).not.toHaveBeenCalled();
    page.fromFilter='2026-10-01'; page.applyFilters(); expect(navigate).toHaveBeenCalledWith(['/activity'],{queryParams:{groupId:7,page:0,type:'EXPENSE_EDITED',category:'FOOD',memberId:'2',from:'2026-10-01',to:'2026-10-06'}});
    expect(page.members().length).toBe(2);
    expect(page.action('EXPENSE_VOIDED')).toBe('voided an expense:');
  });
  it('excludes the sender from recipient choices and prefills suggestions without saving', () => {
    const f = form(); const page = f.componentInstance; expect(page.recipients().map(m => m.userId)).toEqual([1]);
    const transfer = page.suggestions()!.transfers[0]; page.prefill(transfer); expect(page.form.controls.amount.value).toBe('300.00'); expect(api.create).not.toHaveBeenCalled();
    page.prefill({ ...transfer, senderId: 1, amount: '999.00' }); expect(page.form.controls.amount.value).toBe('300.00');
  });
  it('validates money, preserves fields after errors, and reuses retry identifiers', () => {
    api.create.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    const f = form(); const page = f.componentInstance; page.save(); expect(api.create).not.toHaveBeenCalled();
    page.form.patchValue({ amount: '1.001' }); page.save(); expect(api.create).not.toHaveBeenCalled();
    page.form.patchValue({ amount: '300' }); page.save(); page.save();
    expect(api.create.mock.calls[1][1]).toEqual(api.create.mock.calls[0][1]); expect(page.form.controls.amount.value).toBe('300');
    page.form.patchValue({ amount: '301' }); page.save(); expect(api.create.mock.calls[2][1].requestId).not.toBe(api.create.mock.calls[0][1].requestId);
    f.detectChanges(); expect(f.nativeElement.textContent).toContain('Cannot reach');
  });
  it('blocks simultaneous form saves and navigates to the pending record', () => {
    const response = new Subject<Settlement>(); api.create.mockReturnValue(response); const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const f = form(); f.componentInstance.form.patchValue({ amount: '300' }); f.componentInstance.save(); f.componentInstance.save();
    expect(api.create).toHaveBeenCalledOnce(); response.next(pending); response.complete(); expect(navigate).toHaveBeenCalledWith(['/settlements', 8]);
  });
  it('flags pending amounts and keeps archived history available without an entry form', () => {
    groups.detail.mockReturnValue(of({ ...group, group: { ...group.group, archived: true } }));
    api.suggestions.mockReturnValue(of({ groupId: 7, currency: 'INR', transfers: [], pendingAmount: '300.00', pendingCount: 1 }));
    const f = form(); expect(f.nativeElement.querySelector('form')).toBeNull(); expect(f.nativeElement.textContent).toContain('pending repayments');
    expect(f.nativeElement.querySelector('a[href="/settlements/8"]')).not.toBeNull();
  });
  it('requires recipient confirmation and updates the state only after the API answers', () => {
    profile.set({ id: 1, name: 'Alice', email: '' }); api.respond.mockReturnValue(of({ ...pending, status: 'CONFIRMED', respondedAt: '2026-10-06T11:00:00Z' }));
    const f = TestBed.createComponent(SettlementDetailPage); f.detectChanges();
    f.nativeElement.querySelector('.actions button').click(); f.detectChanges(); expect(api.respond).not.toHaveBeenCalled();
    f.nativeElement.querySelector('app-confirmation-panel button').click(); f.detectChanges();
    expect(api.respond).toHaveBeenCalledWith(7, true); expect(f.nativeElement.textContent).toContain('Receipt confirmed'); expect(f.nativeElement.querySelector('.actions')).toBeNull();
  });
  it('hides confirmation controls from the sender and ignores direct attempts', () => {
    const f = TestBed.createComponent(SettlementDetailPage); f.detectChanges(); f.componentInstance.respond(true);
    expect(f.nativeElement.querySelector('.actions')).toBeNull(); expect(api.respond).not.toHaveBeenCalled();
  });
  it('retains a failed rejection for retry and renders rejected payments as excluded from balances', () => {
    profile.set({ id: 1, name: 'Alice', email: '' }); api.respond.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    const f = TestBed.createComponent(SettlementDetailPage); f.detectChanges(); f.componentInstance.choice.set('reject'); f.componentInstance.respond(false); f.detectChanges();
    expect(f.componentInstance.choice()).toBe('reject'); expect(f.nativeElement.textContent).toContain('Cannot reach');
    api.respond.mockReturnValue(of({ ...pending, status: 'REJECTED', respondedAt: '2026-10-06T11:00:00Z' })); f.componentInstance.respond(false); f.detectChanges();
    expect(f.nativeElement.textContent).toContain('does not change balances');
  });
  it('renders denied repayment access without revealing parties and supports retry', () => {
    api.detail.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404, error: { message: 'Repayment not found' } })));
    const f = TestBed.createComponent(SettlementDetailPage); f.detectChanges(); expect(f.nativeElement.textContent).toContain('Repayment not found'); expect(f.nativeElement.textContent).not.toContain('Bob');
    api.detail.mockReturnValue(of(pending)); f.nativeElement.querySelector('app-state-panel button').click(); f.detectChanges(); expect(f.nativeElement.textContent).toContain('Bob');
  });
  it('shows activity events with underlying links and keeps group selection on page changes', async () => {
    api.activity.mockReturnValue(of({ items: [{ type: 'SETTLEMENT_CONFIRMED', expenseId: null, settlementId: 8, description: 'Repayment', actorName: 'Alice', otherName: 'Bob', amount: '300.00', currency: 'INR', occurredAt: '2026-10-06T11:00:00Z' }], page: 0, size: 10, totalItems: 11, totalPages: 2 }));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const f = TestBed.createComponent(ActivityPage); f.detectChanges(); await f.whenStable();
    expect(f.nativeElement.textContent).toContain('confirmed a repayment'); expect(f.nativeElement.querySelector('.activity-list a').getAttribute('href')).toBe('/settlements/8');
    f.componentInstance.changePage(1); expect(navigate).toHaveBeenCalledWith(['/activity'], { queryParams: { groupId: 7, page: 1 } });
  });
});
