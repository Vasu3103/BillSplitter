import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { GroupsApi, GroupSummary, GroupDetail } from '../groups/groups-api';
import { categories } from '../expenses/expenses-api';
import { SettlementsApi, ActivityPageData, ActivityFilters } from '../settlements/settlements-api';
import { errorMessage } from '../../core/form-errors';
import { StatePanel } from '../../shared/state-panel';

@Component({ selector: 'app-activity-page', imports: [StatePanel, RouterLink, FormsModule, CurrencyPipe, DatePipe], styleUrl: '../settlements/settlements.css', template: `
  <p class="eyebrow">STAY UP TO DATE</p><h1>Activity</h1>
  <p class="page-intro">Follow shared expenses and repayments in your groups.</p>
  @if (groupsLoading()) { <app-state-panel kind="loading" title="Loading groups" message="Finding your group history…" /> }
  @else if (groupsError()) { <app-state-panel kind="error" title="Could not load groups" [message]="groupsError()" actionLabel="Try again" (action)="loadGroups()" /> }
  @else if (!groups().length) { <app-state-panel title="No group history yet" message="Create a group or accept an invitation to get started." /><a routerLink="/groups">Go to groups</a> }
  @else {
    <label for="activity-group">Group</label><select id="activity-group" [ngModel]="groupId()" (ngModelChange)="choose($event)">@for (group of groups(); track group.id) { <option [ngValue]="group.id">{{ group.name }}{{ group.archived ? ' (archived)' : '' }}</option> }</select>
    <div class="heading"><a [routerLink]="['/groups', groupId()]">Group details</a><button class="secondary" (click)="load()" [disabled]="loading()">Refresh</button></div>
    <form class="card filters" (ngSubmit)="applyFilters()">
      <div><label for="activity-member">Actor or payer / recipient</label><select id="activity-member" name="member" [(ngModel)]="memberFilter"><option value="">All members</option>@for (member of members(); track member.userId) { <option [value]="member.userId">{{ member.name }}{{ member.status === 'ACTIVE' ? '' : ' (former member)' }}</option> }</select></div>
      <div><label for="activity-category">Expense category</label><select id="activity-category" name="category" [(ngModel)]="categoryFilter"><option value="">All categories and repayments</option>@for (category of categories; track category) { <option [value]="category">{{ category }}</option> }</select></div>
      <div><label for="activity-type">Event type</label><select id="activity-type" name="type" [(ngModel)]="typeFilter"><option value="">All events</option><option value="EXPENSE_CREATED">Expense recorded</option><option value="EXPENSE_EDITED">Expense edited</option><option value="EXPENSE_VOIDED">Expense voided</option><option value="SETTLEMENT_RECORDED">Repayment recorded</option><option value="SETTLEMENT_CONFIRMED">Repayment confirmed</option><option value="SETTLEMENT_REJECTED">Repayment rejected</option></select></div>
      <div><label for="activity-from">From date (UTC)</label><input id="activity-from" name="from" type="date" [(ngModel)]="fromFilter" /></div><div><label for="activity-to">Through date (UTC)</label><input id="activity-to" name="to" type="date" [(ngModel)]="toFilter" /></div>
      <div class="actions"><button type="submit">Apply filters</button><button type="button" class="secondary" (click)="clearFilters()">Clear filters</button></div>
      @if (filterError()) { <p role="alert">{{ filterError() }}</p> }
    </form>
    @if (loading()) { <app-state-panel kind="loading" title="Loading activity" message="Getting recorded bills and repayment responses…" /> }
    @else if (loadError()) { <app-state-panel kind="error" title="Could not load activity" [message]="loadError()" actionLabel="Try again" (action)="load()" /> }
    @else if (data(); as result) {
      @if (!result.totalItems) { <app-state-panel title="No activity yet" message="Expenses and recorded repayments will appear here." /> }
      @else {
        <section class="card"><ul class="items activity-list">@for (event of result.items; track $index) {
          <li><strong>{{ event.actorName }}</strong> {{ action(event.type) }} @if (event.expenseId) { <strong>{{ event.description }}</strong> · Paid by {{ event.otherName }} } @else { <span>{{ event.type === 'SETTLEMENT_RECORDED' ? 'to' : 'from' }} {{ event.otherName }}</span> }
            <p>{{ event.amount | currency:event.currency:'symbol':'1.2-2' }} · {{ event.occurredAt | date:'medium' }}</p>
            @if (event.expenseId) { <a [routerLink]="['/expenses', event.expenseId]">View expense</a> } @else { <a [routerLink]="['/settlements', event.settlementId]">View repayment</a> }
          </li>
        }</ul><nav class="pagination" aria-label="Activity pages"><button class="secondary" [disabled]="page() === 0" (click)="changePage(page() - 1)">Previous</button><span>Page {{ page() + 1 }} of {{ result.totalPages }}</span><button class="secondary" [disabled]="page() + 1 >= result.totalPages" (click)="changePage(page() + 1)">Next</button></nav></section>
      }
    }
  }
` })
export class ActivityPage implements OnInit {
  private readonly api = inject(SettlementsApi);
  private readonly groupApi = inject(GroupsApi);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  private memberRequest?: Subscription;
  readonly members = signal<GroupDetail['members']>([]);
  readonly categories = categories;
  memberFilter = ''; categoryFilter = ''; fromFilter = ''; toFilter = ''; typeFilter = '';
  private filters: ActivityFilters = {};
  readonly filterError = signal('');
  readonly groups = signal<GroupSummary[]>([]);
  readonly groupsLoading = signal(false);
  readonly groupsError = signal('');
  readonly groupId = signal(0);
  readonly page = signal(0);
  readonly data = signal<ActivityPageData | null>(null);
  readonly loading = signal(false);
  readonly loadError = signal('');
  ngOnInit() {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(query => { const id = Number(query.get('groupId')); const page = Number(query.get('page'));
      this.memberFilter = query.get('memberId') ?? ''; this.categoryFilter = query.get('category') ?? ''; this.fromFilter = query.get('from') ?? ''; this.toFilter = query.get('to') ?? ''; this.typeFilter = query.get('type') ?? ''; this.filters = this.currentFilters();
      this.groupId.set(Number.isSafeInteger(id) && id > 0 ? id : 0); this.page.set(Number.isSafeInteger(page) && page >= 0 && page <= 214748364 ? page : 0); if (this.groups().length) this.resolve(); }); this.loadGroups();
  }
  loadGroups() {
    if (this.groupsLoading()) return; this.groupsLoading.set(true); this.groupsError.set('');
    this.groupApi.list().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: groups => { this.groups.set(groups); this.groupsLoading.set(false); if (groups.length) this.resolve(); }, error: error => { this.groupsError.set(errorMessage(error)); this.groupsLoading.set(false); } });
  }
  private resolve() { if (!this.groups().some(g => g.id === this.groupId())) { this.groupId.set(this.groups()[0].id); this.page.set(0); } this.load(); this.memberRequest?.unsubscribe(); this.members.set([]); this.memberRequest = this.groupApi.detail(this.groupId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: detail => this.members.set(detail.members), error: () => this.members.set([]) }); }
  load() {
    this.request?.unsubscribe(); this.data.set(null); this.loading.set(true); this.loadError.set('');
    const source = Object.keys(this.filters).length ? this.api.activity(this.groupId(), this.page(), this.filters) : this.api.activity(this.groupId(), this.page());
    this.request = source.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: data => { this.data.set(data); this.loading.set(false); }, error: error => { this.loadError.set(errorMessage(error)); this.loading.set(false); } });
  }
  choose(groupId: number) { void this.router.navigate(['/activity'], { queryParams: { groupId, page: 0 } }); }
  changePage(page: number) { void this.router.navigate(['/activity'], { queryParams: { groupId: this.groupId(), page, ...this.filters } }); }
  private currentFilters(): ActivityFilters { return Object.fromEntries(Object.entries({ memberId:this.memberFilter, category:this.categoryFilter, from:this.fromFilter, to:this.toFilter, type:this.typeFilter }).filter(([,v]) => v)); }
  applyFilters() { this.filterError.set(''); if (this.fromFilter && this.toFilter && this.fromFilter > this.toFilter) { this.filterError.set('The start date must not follow the end date.'); return; } void this.router.navigate(['/activity'], { queryParams: { groupId:this.groupId(), page:0, ...this.currentFilters() } }); }
  clearFilters() { this.memberFilter = this.categoryFilter = this.fromFilter = this.toFilter = this.typeFilter = ''; this.applyFilters(); }
  action(type: string) { return ({ EXPENSE_CREATED: 'recorded an expense:', EXPENSE_EDITED: 'edited an expense:', EXPENSE_VOIDED: 'voided an expense:', SETTLEMENT_RECORDED: 'recorded a repayment', SETTLEMENT_CONFIRMED: 'confirmed a repayment', SETTLEMENT_REJECTED: 'rejected a repayment' } as Record<string, string>)[type]; }
}
