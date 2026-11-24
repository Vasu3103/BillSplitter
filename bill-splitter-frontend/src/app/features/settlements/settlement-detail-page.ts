import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CurrencyPipe, DatePipe, TitleCasePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { AuthService } from '../../services/auth';
import { StatePanel } from '../../shared/state-panel';
import { ConfirmationPanel } from '../../shared/confirmation-panel';
import { errorMessage } from '../../core/form-errors';
import { SettlementsApi, Settlement } from './settlements-api';

@Component({ selector: 'app-settlement-detail-page', imports: [RouterLink, StatePanel, ConfirmationPanel, CurrencyPipe, DatePipe, TitleCasePipe], styleUrl: './settlements.css', template: `
  <p class="eyebrow">SHARED BILLS</p><h1>Repayment</h1>
  @if (loading()) { <app-state-panel kind="loading" title="Loading repayment" message="Getting the payment record…" /> }
  @else if (loadError()) { <app-state-panel kind="error" title="Repayment unavailable" [message]="loadError()" actionLabel="Try again" (action)="load()" /> }
  @else if (detail(); as record) {
    <a [routerLink]="['/groups', record.groupId, 'repayments']">← Group repayments</a>
    <section class="card"><h2>{{ record.senderName }} → {{ record.recipientName }}</h2><p class="amount">{{ record.amount | currency:record.currency:'symbol':'1.2-2' }}</p>
      <p><strong>{{ record.status | titlecase }}</strong> · {{ record.settlementDate | date:'mediumDate' }}</p>
      <p class="muted">Recorded {{ record.createdAt | date:'medium' }}@if (record.respondedAt) { · Answered {{ record.respondedAt | date:'medium' }} }</p>
      @if (record.status === 'PENDING') { <p class="notice">Waiting for the recipient. This repayment has not changed balances.</p> }
      @else if (record.status === 'CONFIRMED') { <p class="notice">Receipt confirmed. This repayment is included in group balances.</p> }
      @else { <p class="notice">The recipient rejected this record. It does not change balances.</p> }
      @if (actionError()) { <p class="error" role="alert">{{ actionError() }}</p> }
      @if (record.status === 'PENDING' && record.recipientId === auth.profile()?.id) {
        @if (choice(); as action) { <app-confirmation-panel [title]="action === 'confirm' ? 'Confirm receipt?' : 'Reject this record?'" [message]="action === 'confirm' ? 'Confirm only if you received this payment. Confirmation will update both balances.' : 'Reject if you did not receive this payment or the recorded details are incorrect.'" [confirmLabel]="action === 'confirm' ? 'Confirm receipt' : 'Reject record'" [busy]="busy()" (confirm)="respond(action === 'confirm')" (cancel)="choice.set(null)" /> }
        @else { <div class="actions"><button [disabled]="busy()" (click)="choice.set('confirm')">Confirm receipt</button><button class="secondary" [disabled]="busy()" (click)="choice.set('reject')">Reject record</button></div> }
      }
      <p><a [routerLink]="['/groups', record.groupId, 'balances']">View updated balances</a></p>
    </section>
  }
` })
export class SettlementDetailPage implements OnInit {
  readonly auth = inject(AuthService);
  private readonly api = inject(SettlementsApi);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  private mutation?: Subscription;
  private id = 0;
  readonly detail = signal<Settlement | null>(null);
  readonly loading = signal(false);
  readonly loadError = signal('');
  readonly busy = signal(false);
  readonly actionError = signal('');
  readonly choice = signal<'confirm' | 'reject' | null>(null);
  ngOnInit() { this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => { this.mutation?.unsubscribe(); this.id = Number(params.get('id')); this.busy.set(false); this.choice.set(null); this.actionError.set(''); this.load(); }); }
  load() {
    this.request?.unsubscribe(); this.detail.set(null); this.loading.set(true); this.loadError.set('');
    this.request = this.api.detail(this.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: detail => { this.detail.set(detail); this.loading.set(false); }, error: error => { this.loadError.set(errorMessage(error)); this.loading.set(false); } });
  }
  respond(confirm: boolean) {
    if (this.busy() || this.detail()?.status !== 'PENDING' || this.detail()?.recipientId !== this.auth.profile()?.id) return;
    this.busy.set(true); this.actionError.set('');
    this.mutation = this.api.respond(this.id, confirm).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: detail => { this.detail.set(detail); this.busy.set(false); this.choice.set(null); }, error: error => { this.actionError.set(errorMessage(error)); this.busy.set(false); } });
  }
}
