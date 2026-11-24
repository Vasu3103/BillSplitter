import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { AuthService } from '../../services/auth';
import { GroupsApi, GroupDetail } from '../groups/groups-api';
import { ExpensesApi, ExpenseDetail, ExpenseRequest } from './expenses-api';
import { ExpenseFormPage } from './expense-form-page';
import { ExpenseDetailPage } from './expense-detail-page';
import { ExpensesPage } from './expenses-page';
import { equalShares, toPaise, splitShares } from './money';

const group: GroupDetail = { group: { id: 7, name: 'Trip', description: '', currency: 'INR', ownerId: 1, role: 'MEMBER', archived: false, memberCount: 3, createdAt: '' },
  members: [1, 2, 3].map(id => ({ userId: id, name: 'Member ' + id, email: '', role: id === 1 ? 'OWNER' : 'MEMBER', status: 'ACTIVE', joinedAt: '' })), pendingInvitations: [] };
const saved: ExpenseDetail = { expense: { id: 8, groupId: 7, groupName: 'Trip', description: 'Dinner', category: 'FOOD', total: '100.00', currency: 'INR', expenseDate: '2026-10-06', payerId: 1, payerName: 'Member 1', creatorId: 2, creatorName: 'Member 2', createdAt: '2026-10-06T10:00:00Z' },
  shares: equalShares('100', [1, 2, 3]).map(s => ({ ...s, name: 'Member ' + s.userId })) };

describe('Exact money preview', () => {
  it('reconciles exact, percentage and weighted shares at the money limit', () => {
    expect(splitShares('100',[3,1,2],'EXACT',{1:'10',2:'20.01',3:'69.99'}).map(s=>s.amount)).toEqual(['10.00','20.01','69.99']);
    expect(splitShares('100',[3,1,2],'PERCENTAGE',{1:'33.333333',2:'33.333333',3:'33.333334'}).map(s=>s.amount)).toEqual(['33.33','33.33','33.34']);
    expect(splitShares('100',[1,2,3],'WEIGHTED',{1:'1',2:'2',3:'3'}).map(s=>s.amount)).toEqual(['16.67','33.33','50.00']);
    expect(splitShares('0.01',[1,2,3],'WEIGHTED',{1:'1',2:'1',3:'1'}).map(s=>s.amount)).toEqual(['0.01','0.00','0.00']);
    const maximum=splitShares('9999999999.99',[1,2,3],'WEIGHTED',{1:'9999999999.99',2:'1',3:'1'});
    expect(maximum.reduce((sum,s)=>sum+toPaise(s.amount)!,0)).toBe(999999999999);
  });
  it('rejects mismatched totals, imprecise amounts, percentages and zero weights', () => {
    for (const [method,values] of [['EXACT',{1:'10',2:'89'}],['EXACT',{1:'10.001',2:'89.999'}],['PERCENTAGE',{1:'50',2:'49'}],['WEIGHTED',{1:'0',2:'1'}],['WEIGHTED',{1:'1.0000001',2:'1'}]] as const) expect(splitShares('100',[1,2],method,values)).toEqual([]);
    expect(splitShares('100',[1,2],'EXACT',{1:'0',2:'100'}).map(s=>s.amount)).toEqual(['0.00','100.00']);
  });
  it('matches equal, rounded, tiny and maximum totals', () => {
    expect(equalShares('900', [3, 1, 2]).map(s => s.amount)).toEqual(['300.00', '300.00', '300.00']);
    expect(equalShares('100', [3, 1, 2])).toEqual([{ userId: 1, amount: '33.34' }, { userId: 2, amount: '33.33' }, { userId: 3, amount: '33.33' }]);
    expect(equalShares('0.01', [1, 2, 3]).map(s => s.amount)).toEqual(['0.01', '0.00', '0.00']);
    expect(equalShares('9999999999.99', [1, 2, 3]).map(s => s.amount)).toEqual(['3333333333.33', '3333333333.33', '3333333333.33']);
  });
  it('rejects imprecise, nonpositive and unsupported input', () => {
    for (const value of ['0', '-1', '1.001', '1e3', '10000000000', 'NaN', '']) expect(toPaise(value)).toBeNull();
    expect(equalShares('10', [])).toEqual([]); expect(equalShares('10', [1, 1])).toEqual([]);
  });
});

describe('Expense pages', () => {
  const api = { create: vi.fn(), list: vi.fn(), detail: vi.fn(), history: vi.fn(), edit: vi.fn(), void: vi.fn() };
  const groups = { list: vi.fn(), detail: vi.fn() };
  beforeEach(() => {
    Object.values(api).forEach(fn => fn.mockReset()); Object.values(groups).forEach(fn => fn.mockReset());
    groups.list.mockReturnValue(of([group.group])); groups.detail.mockReturnValue(of(group)); api.detail.mockReturnValue(of(saved));
    api.history.mockReturnValue(of({ items: [], page:0, size:10, totalItems:0, totalPages:0 }));
    api.list.mockReturnValue(of({ items: [saved.expense], page: 0, size: 10, totalItems: 11, totalPages: 2 }));
    TestBed.configureTestingModule({ providers: [provideRouter([]),
      { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: '7' })), queryParamMap: of(convertToParamMap({ groupId: '7', page: '0' })) } },
      { provide: AuthService, useValue: { profile: signal({ id: 2, name: 'Member 2', email: '' }) } },
      { provide: GroupsApi, useValue: groups }, { provide: ExpensesApi, useValue: api }
    ] });
  });
  function formFixture() { const f = TestBed.createComponent(ExpenseFormPage); f.detectChanges(); return f; }
  function fill(page: ExpenseFormPage) { page.form.setValue({ description: ' Dinner ', category: 'FOOD', total: '100', expenseDate: '2026-10-06', payerId: 1 }); }
  it('validates split values before sending their server inputs', () => {
    api.create.mockReturnValue(throwError(() => new HttpErrorResponse({ status:0 })));
    const f=formFixture(); const page=f.componentInstance; fill(page); page.setMethod('EXACT'); page.setValue(1,'10'); page.setValue(2,'20'); page.setValue(3,'69'); page.save(); expect(api.create).not.toHaveBeenCalled();
    page.setValue(3,'70'); page.save(); expect(api.create.mock.calls[0][1].splitMethod).toBe('EXACT'); expect(api.create.mock.calls[0][1].splitValues).toEqual([{userId:1,value:'10'},{userId:2,value:'20'},{userId:3,value:'70'}]);
  });
  function editFixture(canEdit=true) {
    TestBed.overrideProvider(ActivatedRoute,{useValue:{paramMap:of(convertToParamMap({expenseId:'8'})),queryParamMap:of(convertToParamMap({}))}});
    api.detail.mockReturnValue(of({...saved,canEdit,expense:{...saved.expense,version:2,splitMethod:'EXACT'},shares:saved.shares.map(s=>({...s,value:s.amount}))}));
    return formFixture();
  }
  it('loads an edit with original inputs, requires a reason and retains its retry key', () => {
    api.edit.mockReturnValue(throwError(() => new HttpErrorResponse({status:0})));
    const f=editFixture(); const page=f.componentInstance; expect(page.form.controls.total.value).toBe('100.00'); expect(page.method()).toBe('EXACT'); expect(page.preview().map(s=>s.amount)).toEqual(['33.34','33.33','33.33']);
    page.save(); expect(api.edit).not.toHaveBeenCalled(); page.reason.set('Receipt correction'); page.save(); page.save(); expect(api.edit.mock.calls[0]).toEqual(api.edit.mock.calls[1]); expect(api.edit.mock.calls[0][2]).toBe(2);
  });
  it('blocks stale edits until an explicit reload and hides unauthorized edit forms', () => {
    api.edit.mockReturnValue(throwError(() => new HttpErrorResponse({status:409,error:{message:'This expense has changed'}})));
    const f=editFixture(); const page=f.componentInstance; page.reason.set('Receipt correction'); page.save(); page.save(); f.detectChanges(); expect(api.edit).toHaveBeenCalledOnce(); expect(page.conflict()).toBe(true); expect(f.nativeElement.textContent).toContain('Reload latest expense');
    api.detail.mockReturnValue(of({...saved,canEdit:false})); page.load(); f.detectChanges(); expect(page.conflict()).toBe(false); expect(f.nativeElement.querySelector('form')).toBeNull();
  });
  it('voids only after confirmation and a reason, preserving retries and revision snapshots', () => {
    api.detail.mockReturnValue(of({...saved,canEdit:true,expense:{...saved.expense,version:0}}));
    api.history.mockReturnValue(of({items:[{version:0,action:'CREATED',actorName:'Member 2',reason:'',occurredAt:saved.expense.createdAt,snapshot:saved}],page:0,size:10,totalItems:1,totalPages:1}));
    api.void.mockReturnValue(throwError(()=>new HttpErrorResponse({status:0})));
    const f=TestBed.createComponent(ExpenseDetailPage); f.detectChanges(); const page=f.componentInstance;
    page.voidExpense(); expect(api.void).not.toHaveBeenCalled(); page.showVoid.set(true); page.voidExpense(); expect(api.void).not.toHaveBeenCalled();
    page.reason.set('Duplicate'); page.voidExpense(); page.voidExpense(); expect(api.void.mock.calls[0]).toEqual(api.void.mock.calls[1]);
    api.void.mockReturnValue(of({...saved,canEdit:false,expense:{...saved.expense,version:1,voided:true}})); page.voidExpense(); f.detectChanges(); expect(f.nativeElement.textContent).toContain('Voided expense'); expect(f.nativeElement.textContent).toContain('Revision history'); expect(page.showVoid()).toBe(false);
  });
  it('defaults active participants and payer, previews shares and validates before saving', () => {
    const f = formFixture(); const page = f.componentInstance;
    expect(page.form.controls.payerId.value).toBe(2); expect(page.participants()).toEqual([1, 2, 3]);
    page.save(); expect(api.create).not.toHaveBeenCalled(); fill(page);
    expect(page.preview().map(s => s.amount)).toEqual(['33.34', '33.33', '33.33']);
    page.participants.set([]); page.save(); expect(api.create).not.toHaveBeenCalled();
    page.participants.set([1, 2]); page.form.controls.total.setValue('1.001'); page.save(); expect(api.create).not.toHaveBeenCalled();
  });
  it('reuses the identifier after a lost response and changes it for changed payloads', () => {
    api.create.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    const f = formFixture(); const page = f.componentInstance; fill(page); page.save(); page.save();
    const first = api.create.mock.calls[0][1] as ExpenseRequest;
    const second = api.create.mock.calls[1][1] as ExpenseRequest;
    expect(second).toEqual(first); expect(first.total).toBe('100.00'); expect(first.description).toBe('Dinner');
    expect(page.form.controls.total.value).toBe('100'); expect(page.busy()).toBe(false);
    page.form.controls.total.setValue('101'); page.save();
    expect(api.create.mock.calls[2][1].requestId).not.toBe(first.requestId);
    f.detectChanges(); expect(f.nativeElement.querySelector('[role="alert"]').textContent).toContain('Cannot reach');
  });
  it('blocks simultaneous saves and navigates to the saved detail', () => {
    const response = new Subject<ExpenseDetail>(); api.create.mockReturnValue(response);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const f = formFixture(); fill(f.componentInstance); f.componentInstance.save(); f.componentInstance.save(); f.detectChanges();
    expect(api.create).toHaveBeenCalledOnce(); expect(f.nativeElement.querySelector('button[type="submit"]').disabled).toBe(true);
    response.next(saved); response.complete(); expect(navigate).toHaveBeenCalledWith(['/expenses', 8]);
  });
  it('allows a payer outside the selected participants', () => {
    api.create.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    const f = formFixture(); fill(f.componentInstance); f.componentInstance.toggle(1); f.componentInstance.save();
    expect(api.create.mock.calls[0][1].payerId).toBe(1); expect(api.create.mock.calls[0][1].participantIds).toEqual([2, 3]);
  });
  it('hides the form for archived groups and renders authorization errors without group data', () => {
    groups.detail.mockReturnValue(of({ ...group, group: { ...group.group, archived: true } }));
    const f = formFixture(); f.componentInstance.save(); expect(f.nativeElement.querySelector('form')).toBeNull(); expect(api.create).not.toHaveBeenCalled();
    groups.detail.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404, error: { message: 'Group not found' } })));
    f.componentInstance.load(); f.detectChanges(); expect(f.nativeElement.textContent).toContain('Group not found'); expect(f.nativeElement.textContent).not.toContain('Member 1');
  });
  it('loads a group-scoped paginated list and retains the group in page navigation', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const f = TestBed.createComponent(ExpensesPage); f.detectChanges();
    expect(api.list).toHaveBeenCalledWith(7, 0); expect(f.nativeElement.textContent).toContain('Dinner');
    f.componentInstance.changePage(1); expect(navigate).toHaveBeenCalledWith(['/expenses'], { queryParams: { groupId: 7, page: 1 } });
  });
  it('shows a retryable list error and an empty group state', () => {
    api.list.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    const f = TestBed.createComponent(ExpensesPage); f.detectChanges(); expect(f.nativeElement.textContent).toContain('Cannot reach');
    api.list.mockReturnValue(of({ items: [], page: 0, size: 10, totalItems: 0, totalPages: 0 }));
    f.nativeElement.querySelector('app-state-panel button').click(); f.detectChanges(); expect(f.nativeElement.textContent).toContain('No expenses yet');
  });
  it('displays persisted shares and replaces them with a safe denied-access state', () => {
    const f = TestBed.createComponent(ExpenseDetailPage); f.detectChanges();
    expect(f.nativeElement.querySelectorAll('.share-list li').length).toBe(3); expect(f.nativeElement.textContent).toContain('33.34');
    api.detail.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404, error: { message: 'Expense not found' } })));
    f.componentInstance.load(); f.detectChanges(); expect(f.nativeElement.textContent).toContain('Expense not found'); expect(f.nativeElement.textContent).not.toContain('Dinner');
  });
});
