import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CurrencyPipe, DatePipe, TitleCasePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { combineLatest, forkJoin, Subscription } from 'rxjs';
import { AuthService } from '../../services/auth';
import { errorMessage } from '../../core/form-errors';
import { StatePanel } from '../../shared/state-panel';
import { GroupsApi, GroupDetail } from '../groups/groups-api';
import { decimal, toPaise } from '../expenses/money';
import { SettlementsApi, SettlementPage, Suggestions, Transfer } from './settlements-api';

function today() { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'); }
@Component({ selector: 'app-repayments-page', imports: [RouterLink, StatePanel, ReactiveFormsModule, CurrencyPipe, DatePipe, TitleCasePipe], templateUrl: './repayments-page.html', styleUrl: './settlements.css' })
export class RepaymentsPage implements OnInit {
  readonly auth = inject(AuthService);
  private readonly api = inject(SettlementsApi);
  private readonly groups = inject(GroupsApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private request?: Subscription;
  private mutation?: Subscription;
  private id = 0;
  private fingerprint = '';
  private requestId = '';
  readonly detail = signal<GroupDetail | null>(null);
  readonly list = signal<SettlementPage | null>(null);
  readonly suggestions = signal<Suggestions | null>(null);
  readonly loading = signal(false);
  readonly loadError = signal('');
  readonly busy = signal(false);
  readonly saveError = signal('');
  readonly page = signal(0);
  readonly form = inject(FormBuilder).nonNullable.group({ recipientId: [0, Validators.min(1)],
    amount: ['', [Validators.required, c => toPaise(String(c.value)) === null ? { money: true } : null]], settlementDate: [today(), Validators.required] });
  ngOnInit() {
    combineLatest([this.route.paramMap, this.route.queryParamMap]).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(([params, query]) => {
      const id = Number(params.get('id')); if (id !== this.id) { this.mutation?.unsubscribe(); this.form.enable({ emitEvent: false }); this.form.reset(); this.busy.set(false); this.saveError.set(''); this.fingerprint = ''; this.requestId = ''; }
      this.id = id; const page = Number(query.get('page')); this.page.set(Number.isSafeInteger(page) && page >= 0 && page <= 214748364 ? page : 0); this.load();
    });
  }
  recipients() { return this.detail()?.members.filter(m => m.status === 'ACTIVE' && m.userId !== this.auth.profile()?.id) ?? []; }
  load() {
    this.request?.unsubscribe(); this.detail.set(null); this.list.set(null); this.suggestions.set(null); this.loading.set(true); this.loadError.set('');
    this.request = forkJoin({ detail: this.groups.detail(this.id), list: this.api.list(this.id, this.page()), suggestions: this.api.suggestions(this.id) }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => { this.detail.set(result.detail); this.list.set(result.list); this.suggestions.set(result.suggestions); this.loading.set(false); if (!this.form.controls.recipientId.value) this.form.controls.recipientId.setValue(this.recipients()[0]?.userId ?? 0); },
      error: error => { this.loadError.set(errorMessage(error)); this.loading.set(false); }
    });
  }
  prefill(transfer: Transfer) { if (!this.busy() && transfer.senderId === this.auth.profile()?.id && !this.detail()?.group.archived) { this.form.patchValue({ recipientId: transfer.recipientId, amount: transfer.amount }); this.form.markAsDirty(); } }
  save() {
    if (this.busy() || this.detail()?.group.archived || !this.detail()) return;
    this.form.markAllAsTouched(); if (this.form.invalid) return;
    const value = this.form.getRawValue(); const payload = { recipientId: Number(value.recipientId), amount: decimal(toPaise(value.amount)!), settlementDate: value.settlementDate, currency: this.detail()!.group.currency };
    const fingerprint = JSON.stringify({ groupId: this.id, ...payload }); if (fingerprint !== this.fingerprint) { this.fingerprint = fingerprint; this.requestId = crypto.randomUUID(); }
    this.busy.set(true); this.saveError.set(''); this.form.disable({ emitEvent: false });
    this.mutation = this.api.create(this.id, { ...payload, requestId: this.requestId }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => { this.busy.set(false); this.form.enable({ emitEvent: false }); void this.router.navigate(['/settlements', result.id]); },
      error: error => { this.busy.set(false); this.form.enable({ emitEvent: false }); this.saveError.set(errorMessage(error)); }
    });
  }
  changePage(page: number) { void this.router.navigate(['/groups', this.id, 'repayments'], { queryParams: { page } }); }
}
