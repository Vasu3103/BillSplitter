import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CurrencyPipe, TitleCasePipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription, switchMap, of, Observable } from 'rxjs';
import { AuthService } from '../../services/auth';
import { errorMessage } from '../../core/form-errors';
import { StatePanel } from '../../shared/state-panel';
import { GroupsApi, GroupDetail } from '../groups/groups-api';
import { categories, Category, ExpensesApi, ExpenseDetail, SplitMethod } from './expenses-api';
import { splitShares, toPaise, decimal } from './money';

function today() { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'); }
@Component({ selector: 'app-expense-form-page', imports: [RouterLink, ReactiveFormsModule, StatePanel, CurrencyPipe, TitleCasePipe],
  templateUrl: './expense-form-page.html', styleUrl: './expenses.css' })
export class ExpenseFormPage implements OnInit {
  private readonly groups = inject(GroupsApi);
  private readonly api = inject(ExpensesApi);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private loadRequest?: Subscription;
  private saveRequest?: Subscription;
  private id = 0;
  private fingerprint = '';
  private requestId = '';
  readonly detail = signal<GroupDetail | null>(null);
  readonly loading = signal(false);
  readonly loadError = signal('');
  readonly saveError = signal('');
  readonly busy = signal(false);
  readonly participants = signal<number[]>([]);
  readonly amount = signal('');
  readonly submitted = signal(false);
  readonly categories = categories;
  readonly method = signal<SplitMethod>('EQUAL');
  readonly splitValues = signal<Record<number,string>>({});
  readonly original = signal<ExpenseDetail | null>(null);
  readonly editing = signal(false);
  readonly reason = signal('');
  readonly conflict = signal(false);
  private expenseId = 0;
  readonly form = inject(FormBuilder).nonNullable.group({
    description: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(200)]],
    category: ['OTHER' as Category, Validators.required],
    total: ['', [Validators.required, control => toPaise(String(control.value)) === null ? { money: true } : null]],
    expenseDate: [today(), [Validators.required, Validators.pattern(/^\d{4}-\d{2}-\d{2}$/)]],
    payerId: [0, [Validators.required, Validators.min(1)]]
  });
  ngOnInit() {
    this.form.controls.total.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(value => this.amount.set(value));
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.loadRequest?.unsubscribe(); this.saveRequest?.unsubscribe(); this.busy.set(false);
      this.expenseId = Number(params.get('expenseId')); this.editing.set(this.expenseId > 0); this.original.set(null);
      this.id = Number(params.get('id')); this.fingerprint = ''; this.requestId = ''; this.form.enable({ emitEvent: false }); this.form.reset();
      this.method.set('EQUAL'); this.splitValues.set({}); this.reason.set(''); this.conflict.set(false);
      this.participants.set([]); this.amount.set(''); this.submitted.set(false); this.saveError.set(''); this.load();
    });
  }
  members() { const original = this.original(); return this.detail()?.members.filter(m => m.status === 'ACTIVE' || original?.shares.some(s => s.userId === m.userId) || original?.expense.payerId === m.userId) ?? []; }
  preview() { return splitShares(this.amount(), this.participants(), this.method(), this.splitValues()).map(s => ({ ...s, name: this.members().find(m => m.userId === s.userId)?.name ?? '' })); }
  setMethod(value: string) { if (!this.busy()) this.method.set(value as SplitMethod); }
  setValue(id: number, value: string) { if (!this.busy()) this.splitValues.update(values => ({ ...values, [id]:value })); }
  toggle(id: number) { if (!this.busy()) this.participants.update(ids => ids.includes(id) ? ids.filter(v => v !== id) : [...ids, id]); }
  load() {
    this.loadRequest?.unsubscribe(); this.detail.set(null); this.loading.set(true); this.loadError.set('');
    const originalRequest: Observable<ExpenseDetail | null> = this.editing() ? this.api.detail(this.expenseId) : of(null);
    this.loadRequest = originalRequest.pipe(
      switchMap(original => { this.original.set(original); if (original) this.id = original.expense.groupId; return this.groups.detail(this.id); }), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: detail => {
        this.detail.set(detail); this.loading.set(false);
        this.participants.set(this.members().slice(0, 100).map(m => m.userId));
        this.form.controls.payerId.setValue(this.auth.profile()?.id ?? 0);
        const original = this.original();
        if (original) {
          const e = original.expense;
          this.form.setValue({ description:e.description, category:e.category, total:e.total, expenseDate:e.expenseDate, payerId:e.payerId });
          this.participants.set(original.shares.map(s => s.userId)); this.method.set(e.splitMethod ?? 'EQUAL');
          this.splitValues.set(Object.fromEntries(original.shares.map(s => [s.userId, s.value ?? s.amount])));
        }
        this.conflict.set(false); this.saveError.set(''); this.fingerprint = ''; this.requestId = '';
      }, error: error => { this.loadError.set(errorMessage(error)); this.loading.set(false); }
    });
  }
  save() {
    if (this.busy() || this.conflict() || !this.detail() || this.detail()?.group.archived || this.editing() && !this.original()?.canEdit) return;
    this.submitted.set(true); this.form.markAllAsTouched();
    if (this.form.invalid || !this.participants().length || this.participants().length > 100 || !this.preview().length || this.editing() && (!this.reason().trim() || this.reason().length > 500)) return;
    const value = this.form.getRawValue();
    const payload = { description: value.description.trim(), category: value.category,
      total: decimal(toPaise(value.total)!), currency: this.detail()!.group.currency, expenseDate: value.expenseDate,
      payerId: Number(value.payerId), participantIds: [...this.participants()].sort((a, b) => a - b), splitMethod:this.method(),
      ...(this.method() === 'EQUAL' ? {} : { splitValues:[...this.participants()].sort((a,b) => a-b).map(userId => ({ userId,value:this.splitValues()[userId] })) }) };
    const fingerprint = JSON.stringify({ groupId: this.id, ...payload, reason:this.editing() ? this.reason().trim() : '' });
    if (fingerprint !== this.fingerprint) { this.fingerprint = fingerprint; this.requestId = crypto.randomUUID(); }
    this.busy.set(true); this.saveError.set(''); this.form.disable({ emitEvent: false });
    const request = { ...payload, requestId: this.requestId };
    this.saveRequest = (this.editing() ? this.api.edit(this.expenseId, request, this.original()!.expense.version!, this.reason().trim()) : this.api.create(this.id, request)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => { this.busy.set(false); this.form.enable({ emitEvent: false }); void this.router.navigate(['/expenses', result.expense.id]); },
      error: error => { this.busy.set(false); this.form.enable({ emitEvent: false }); this.saveError.set(errorMessage(error)); if (this.editing() && error.status === 409) this.conflict.set(true); }
    });
  }
}
