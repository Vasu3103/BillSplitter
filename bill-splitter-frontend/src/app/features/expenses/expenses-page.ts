import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { GroupsApi, GroupSummary } from '../groups/groups-api';
import { ExpensesApi, ExpensePage } from './expenses-api';
import { errorMessage } from '../../core/form-errors';
import { StatePanel } from '../../shared/state-panel';

@Component({ selector: 'app-expenses-page', imports: [RouterLink, StatePanel, CurrencyPipe, DatePipe, FormsModule],
  styleUrl: './expenses.css', template: `
  <p class="eyebrow">SHARED BILLS</p><h1>Expenses</h1>
  <p class="page-intro">See who paid and how each bill was shared.</p>
  @if (groupsLoading()) { <app-state-panel kind="loading" title="Loading groups" message="Finding your shared bills…" /> }
  @else if (groupsError()) { <app-state-panel kind="error" title="Could not load groups" [message]="groupsError()" actionLabel="Try again" (action)="loadGroups()" /> }
  @else if (!groups().length) {
    <app-state-panel title="Start with a group" message="Create a group or accept an invitation to record shared expenses." /><a class="button-link" routerLink="/groups">Go to groups</a>
  } @else {
    <div class="toolbar"><div><label for="expense-group">Group</label><select id="expense-group" [ngModel]="groupId()" (ngModelChange)="choose($event)">
      @for (g of groups(); track g.id) { <option [ngValue]="g.id">{{ g.name }}{{ g.archived ? ' (archived)' : '' }}</option> }
    </select></div>
    @if (selectedGroup(); as group) {
      <a class="secondary-link" [routerLink]="['/groups', group.id]">Group details</a>
      @if (!group.archived) { <a class="button-link" [routerLink]="['/groups', group.id, 'expenses', 'new']">Add expense</a> }
    }</div>
    @if (selectedGroup()?.archived) { <p class="notice">Archived expenses are available as read-only history.</p> }
    @if (loading()) { <app-state-panel kind="loading" title="Loading expenses" message="Getting this group's bills…" /> }
    @else if (loadError()) { <app-state-panel kind="error" title="Could not load expenses" [message]="loadError()" actionLabel="Try again" (action)="load()" /> }
    @else if (result(); as data) {
      @if (!data.totalItems) { <app-state-panel title="No expenses yet" message="Record the first shared bill for this group." /> }
      @else {
        <p class="muted">{{ data.totalItems }} {{ data.totalItems === 1 ? 'expense' : 'expenses' }} · Newest expense date first</p>
        <ul class="expense-list">@for (expense of data.items; track expense.id) {
          <li><a [routerLink]="['/expenses', expense.id]"><div><strong>{{ expense.description }}</strong>@if (expense.voided) { <p>Voided · excluded from balances</p> }<p>{{ expense.expenseDate | date:'mediumDate' }} · Paid by {{ expense.payerName }}</p></div><strong>{{ expense.total | currency:expense.currency:'symbol':'1.2-2' }}</strong></a></li>
        }</ul>
        @if (!data.items.length) { <p class="notice">There are no expenses on this page. Return to the previous page.</p> }
        <nav class="pagination" aria-label="Expense pages"><button class="secondary" [disabled]="page() === 0" (click)="changePage(page() - 1)">Previous</button><span>Page {{ page() + 1 }} of {{ data.totalPages }}</span><button class="secondary" [disabled]="page() + 1 >= data.totalPages" (click)="changePage(page() + 1)">Next</button></nav>
      }
    }
  }
` })
export class ExpensesPage implements OnInit {
  private readonly groupApi = inject(GroupsApi);
  private readonly api = inject(ExpensesApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  readonly groups = signal<GroupSummary[]>([]);
  readonly groupId = signal(0);
  readonly page = signal(0);
  readonly groupsLoading = signal(false);
  readonly groupsError = signal('');
  readonly loading = signal(false);
  readonly loadError = signal('');
  readonly result = signal<ExpensePage | null>(null);
  ngOnInit() {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const id = Number(params.get('groupId')); const page = Number(params.get('page'));
      this.groupId.set(Number.isSafeInteger(id) && id > 0 ? id : 0);
      this.page.set(Number.isSafeInteger(page) && page >= 0 && page <= 214748364 ? page : 0);
      if (this.groups().length) this.resolveGroup();
    });
    this.loadGroups();
  }
  selectedGroup() { return this.groups().find(g => g.id === this.groupId()); }
  loadGroups() {
    if (this.groupsLoading()) return;
    this.groupsLoading.set(true); this.groupsError.set('');
    this.groupApi.list().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: groups => { this.groups.set(groups); this.groupsLoading.set(false); if (groups.length) this.resolveGroup(); },
      error: error => { this.groupsError.set(errorMessage(error)); this.groupsLoading.set(false); }
    });
  }
  private resolveGroup() {
    if (!this.selectedGroup()) { this.groupId.set(this.groups()[0].id); this.page.set(0); }
    this.load();
  }
  choose(groupId: number) { void this.router.navigate(['/expenses'], { queryParams: { groupId, page: 0 } }); }
  changePage(page: number) { void this.router.navigate(['/expenses'], { queryParams: { groupId: this.groupId(), page } }); }
  load() {
    this.request?.unsubscribe(); this.result.set(null); this.loading.set(true); this.loadError.set('');
    this.request = this.api.list(this.groupId(), this.page()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => { this.result.set(result); this.loading.set(false); },
      error: error => { this.loadError.set(errorMessage(error)); this.loading.set(false); }
    });
  }
}
