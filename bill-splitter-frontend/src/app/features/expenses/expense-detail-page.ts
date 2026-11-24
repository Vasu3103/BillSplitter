import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CurrencyPipe, DatePipe, TitleCasePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { ExpensesApi, ExpenseDetail, RevisionPage } from './expenses-api';
import { ConfirmationPanel } from '../../shared/confirmation-panel';
import { errorMessage } from '../../core/form-errors';
import { StatePanel } from '../../shared/state-panel';

@Component({ selector: 'app-expense-detail-page', imports: [RouterLink, StatePanel, ConfirmationPanel, CurrencyPipe, DatePipe, TitleCasePipe],
  styleUrl: './expenses.css', template: `
  @if (loading()) { <h1>Expense</h1><app-state-panel kind="loading" title="Loading expense" message="Getting the bill and its shares…" /> }
  @else if (loadError()) { <h1>Expense unavailable</h1><app-state-panel kind="error" title="Could not open this expense" [message]="loadError()" actionLabel="Try again" (action)="load()" /> }
  @else if (detail(); as data) {
    <a class="back-link" routerLink="/expenses" [queryParams]="{ groupId: data.expense.groupId }">← Expenses in {{ data.expense.groupName }}</a>
    <p class="eyebrow">{{ data.expense.category | titlecase }} · {{ data.expense.splitMethod ?? 'EQUAL' }} SPLIT · Revision {{ data.expense.version ?? 0 }}</p><h1>{{ data.expense.description }}</h1>
    @if (data.expense.voided) { <p class="notice" role="status">Voided expense. Retained for history and excluded from balances. Confirmed repayments remain recorded.</p> }
    @if (data.canEdit) { <div class="toolbar"><a class="button-link" [routerLink]="['/expenses', data.expense.id, 'edit']">Edit expense</a><button class="secondary" (click)="showVoid.set(true)" [disabled]="busy()">Void expense</button></div> }
    @if (showVoid()) {
      <label for="void-reason">Reason for voiding</label><textarea id="void-reason" maxlength="500" [value]="reason()" [disabled]="busy()" (input)="reason.set($any($event.target).value)"></textarea>
      <app-confirmation-panel title="Void this expense?" message="This bill will stop contributing to balances. Its shares and revisions remain in history, and confirmed repayments stay recorded." confirmLabel="Void expense" [busy]="busy()" (cancel)="showVoid.set(false)" (confirm)="voidExpense()" />
    }
    @if (changeError()) { <p role="alert" class="error">{{ changeError() }}</p> }
    @if (conflict()) { <button class="secondary" (click)="load()">Reload latest expense</button> }
    <p class="total">{{ data.expense.total | currency:data.expense.currency:'symbol':'1.2-2' }}</p>
    <div class="expense-grid"><section class="card"><h2>Bill details</h2><dl>
      <dt>Group</dt><dd><a [routerLink]="['/groups', data.expense.groupId]">{{ data.expense.groupName }}</a></dd>
      <dt>Expense date</dt><dd>{{ data.expense.expenseDate | date:'mediumDate' }}</dd>
      <dt>Paid by</dt><dd>{{ data.expense.payerName }}</dd><dt>Recorded by</dt><dd>{{ data.expense.creatorName }}</dd>
      <dt>Recorded on</dt><dd>{{ data.expense.createdAt | date:'medium' }}</dd>
    </dl></section>
    <section class="card"><h2>Participants and shares</h2><ul class="share-list">@for (share of data.shares; track share.userId) {
      <li><span>{{ share.name }}</span><strong>{{ share.amount | currency:data.expense.currency:'symbol':'1.2-2' }}</strong></li>
    }</ul><p class="muted">{{ data.shares.length }} {{ data.shares.length === 1 ? 'participant' : 'participants' }} · Shares include any rounding adjustment.</p></section></div>
    <section class="card revision-history"><h2>Revision history</h2>
      @if (historyLoading()) { <p>Loading revisions…</p> }
      @else if (historyError()) { <p role="alert">{{ historyError() }}</p><button class="secondary" (click)="loadHistory()">Retry history</button> }
      @else if (history(); as result) {
        @for (revision of result.items; track revision.version) {
          <details><summary>Revision {{ revision.version }} · {{ revision.action | titlecase }} by {{ revision.actorName }} · {{ revision.occurredAt | date:'medium' }}</summary>
            <p>{{ revision.reason || 'Original record' }}</p>
            <dl><dt>Description</dt><dd>{{ revision.snapshot.expense.description }}</dd><dt>Category</dt><dd>{{ revision.snapshot.expense.category | titlecase }}</dd>
              <dt>Total / payer / date</dt><dd>{{ revision.snapshot.expense.total | currency:data.expense.currency:'symbol':'1.2-2' }} · {{ revision.snapshot.expense.payerName }} · {{ revision.snapshot.expense.expenseDate | date:'mediumDate' }}</dd>
              <dt>Split method</dt><dd>{{ revision.snapshot.expense.splitMethod }}</dd></dl>
            <ul class="share-list">@for (share of revision.snapshot.shares; track share.userId) { <li><span>{{ share.name }}{{ share.value ? ' (input: ' + share.value + ')' : '' }}</span><strong>{{ share.amount | currency:data.expense.currency:'symbol':'1.2-2' }}</strong></li> }</ul>
          </details>
        }
        <nav class="pagination" aria-label="Revision pages"><button class="secondary" [disabled]="historyPage() === 0" (click)="changeHistoryPage(-1)">Previous revisions</button><span>Page {{ historyPage() + 1 }} of {{ result.totalPages }}</span><button class="secondary" [disabled]="historyPage() + 1 >= result.totalPages" (click)="changeHistoryPage(1)">Next revisions</button></nav>
      }
    </section>
  }
` })
export class ExpenseDetailPage implements OnInit {
  private readonly api = inject(ExpensesApi);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  private historyRequest?: Subscription;
  private changeRequest?: Subscription;
  private voidKey = '';
  private voidFingerprint = '';
  private id = 0;
  readonly detail = signal<ExpenseDetail | null>(null);
  readonly loading = signal(false);
  readonly loadError = signal('');
  readonly history = signal<RevisionPage | null>(null);
  readonly historyPage = signal(0);
  readonly historyLoading = signal(false);
  readonly historyError = signal('');
  readonly showVoid = signal(false);
  readonly reason = signal('');
  readonly busy = signal(false);
  readonly changeError = signal('');
  readonly conflict = signal(false);
  ngOnInit() { this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => { this.id = Number(params.get('id')); this.load(); }); }
  load() {
    this.changeRequest?.unsubscribe(); this.busy.set(false); this.showVoid.set(false); this.changeError.set(''); this.conflict.set(false); this.historyRequest?.unsubscribe(); this.history.set(null); this.historyPage.set(0);
    this.request?.unsubscribe(); this.detail.set(null); this.loading.set(true); this.loadError.set('');
    this.request = this.api.detail(this.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: detail => { this.detail.set(detail); this.loading.set(false); this.loadHistory(); },
      error: error => { this.loadError.set(errorMessage(error)); this.loading.set(false); }
    });
  }
  loadHistory() {
    this.historyRequest?.unsubscribe(); this.historyLoading.set(true); this.historyError.set('');
    this.historyRequest = this.api.history(this.id, this.historyPage()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: history => { this.history.set(history); this.historyLoading.set(false); }, error: error => { this.historyError.set(errorMessage(error)); this.historyLoading.set(false); } });
  }
  changeHistoryPage(change: number) { this.historyPage.update(page => page + change); this.loadHistory(); }
  voidExpense() {
    if (this.busy() || this.conflict() || !this.detail()?.canEdit || !this.showVoid()) return;
    if (!this.reason().trim()) { this.changeError.set('Enter a reason for voiding.'); return; }
    const fingerprint = this.detail()!.expense.version + ':' + this.reason().trim();
    if (fingerprint !== this.voidFingerprint) { this.voidFingerprint = fingerprint; this.voidKey = crypto.randomUUID(); }
    this.busy.set(true); this.changeError.set('');
    this.changeRequest = this.api.void(this.id, this.voidKey, this.detail()!.expense.version!, this.reason().trim()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: detail => { this.detail.set(detail); this.busy.set(false); this.showVoid.set(false); this.historyPage.set(0); this.loadHistory(); },
      error: error => { this.busy.set(false); this.changeError.set(errorMessage(error)); if (error.status === 409) this.conflict.set(true); }
    });
  }
}
