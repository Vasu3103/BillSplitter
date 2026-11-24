import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CurrencyPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth';
import { StatePanel } from '../../shared/state-panel';
import { errorMessage } from '../../core/form-errors';
import { BalancesApi, DashboardSummary, balanceLabel, absoluteMoney } from '../expenses/balances-api';

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, StatePanel, CurrencyPipe],
  template: `
    <p class="eyebrow">OVERVIEW</p>
    <h1>Welcome, {{ auth.profile()?.name }}</h1>
    <p class="page-intro">A home for your groups, shared bills, and repayments.</p>
    <div class="heading"><h2>Your balances</h2><button class="secondary" [disabled]="loading()" (click)="load()">Refresh</button></div>
    @if (loading()) { <app-state-panel kind="loading" title="Loading your summary" message="Adding up your group balances…" /> }
    @else if (loadError()) { <app-state-panel kind="error" title="Could not load your summary" [message]="loadError()" actionLabel="Try again" (action)="load()" /> }
    @else if (summary(); as data) {
      @if (!data.groups.length) {
      <app-state-panel title="Start with a group"
      message="Create a group for your household or next trip, invite friends, and record shared expenses with equal splits.">
      <a class="action-link" routerLink="/groups">Manage groups and invitations →</a>
      </app-state-panel>
      } @else {
        @for (currency of data.currencies; track currency.currency) {
          <p class="eyebrow">{{ currency.currency }}</p><div class="summary-grid">
            <section class="card"><h2>You owe</h2><p class="money">{{ currency.owed | currency:currency.currency:'symbol':'1.2-2' }}</p></section>
            <section class="card"><h2>You should receive</h2><p class="money">{{ currency.receivable | currency:currency.currency:'symbol':'1.2-2' }}</p></section>
            <section class="card"><h2>Net balance</h2><p class="money">{{ currency.net | currency:currency.currency:'symbol':'1.2-2' }}</p></section>
          </div>
        }
        <p class="muted">Owed and receivable are kept separate across groups. Archived groups are included; a net balance does not settle money between groups.</p>
        <ul class="balance-list">@for (group of data.groups; track group.groupId) {
          <li><div><a [routerLink]="['/groups', group.groupId, 'balances']"><strong>{{ group.groupName }}</strong></a>
            @if (group.archived) { <p class="muted">Archived</p> }
            <p>{{ label(group.balance) }} <strong>{{ absolute(group.balance) | currency:group.currency:'symbol':'1.2-2' }}</strong></p>
          </div><a [routerLink]="['/groups', group.groupId, 'balances']">Explain balance</a></li>
        }</ul>
      }
    }
    <div class="quick-links">
      <a routerLink="/expenses"><h2>Expenses</h2><p>Record bills and see each member's share.</p><span>View expenses →</span></a>
      <a routerLink="/activity"><h2>Activity</h2><p>Follow updates across your groups.</p><span>View activity →</span></a>
      <a routerLink="/account"><h2>Your account</h2><p>View your profile and session details.</p><span>View account →</span></a>
    </div>
  `,
  styleUrl: '../expenses/balances.css'
})
export class Dashboard implements OnInit {
  readonly auth = inject(AuthService);
  private readonly api = inject(BalancesApi);
  private readonly destroyRef = inject(DestroyRef);
  readonly summary = signal<DashboardSummary | null>(null);
  readonly loading = signal(false);
  readonly loadError = signal('');
  readonly label = balanceLabel;
  readonly absolute = absoluteMoney;
  ngOnInit() { this.load(); }
  load() {
    if (this.loading()) return;
    this.loading.set(true); this.summary.set(null); this.loadError.set('');
    this.api.dashboard().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: summary => { this.summary.set(summary); this.loading.set(false); },
      error: error => { this.loadError.set(errorMessage(error)); this.loading.set(false); }
    });
  }
}
