import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { combineLatest, Subscription } from 'rxjs';
import { AuthService } from '../../services/auth';
import { errorMessage } from '../../core/form-errors';
import { StatePanel } from '../../shared/state-panel';
import { BalancesApi, GroupBalances, Explanation, balanceLabel, absoluteMoney } from './balances-api';
import { SettlementsApi, RepaymentExplanation } from '../settlements/settlements-api';

@Component({ selector: 'app-group-balances-page', imports: [RouterLink, StatePanel, CurrencyPipe, DatePipe, FormsModule],
  templateUrl: './group-balances-page.html', styleUrl: './balances.css' })
export class GroupBalancesPage implements OnInit {
  private readonly api = inject(BalancesApi);
  private readonly repaymentsApi = inject(SettlementsApi);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private groupRequest?: Subscription;
  private entryRequest?: Subscription;
  private repaymentRequest?: Subscription;
  private id = 0;
  readonly userId = signal(0);
  readonly page = signal(0);
  readonly data = signal<GroupBalances | null>(null);
  readonly explanation = signal<Explanation | null>(null);
  readonly loading = signal(false);
  readonly loadError = signal('');
  readonly entryLoading = signal(false);
  readonly entryError = signal('');
  readonly repayments = signal<RepaymentExplanation | null>(null);
  readonly repaymentPage = signal(0);
  readonly repaymentLoading = signal(false);
  readonly repaymentError = signal('');
  readonly label = balanceLabel;
  readonly absolute = absoluteMoney;
  ngOnInit() {
    combineLatest([this.route.paramMap, this.route.queryParamMap]).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(([params, query]) => {
      this.id = Number(params.get('id'));
      const userId = Number(query.get('userId')); const page = Number(query.get('page'));
      this.userId.set(Number.isSafeInteger(userId) && userId > 0 ? userId : this.auth.profile()?.id ?? 0);
      this.page.set(Number.isSafeInteger(page) && page >= 0 && page <= 214748364 ? page : 0);
      const repaymentPage = Number(query.get('repaymentPage')); this.repaymentPage.set(Number.isSafeInteger(repaymentPage) && repaymentPage >= 0 && repaymentPage <= 214748364 ? repaymentPage : 0);
      this.load();
    });
  }
  load() {
    this.groupRequest?.unsubscribe(); this.entryRequest?.unsubscribe(); this.repaymentRequest?.unsubscribe(); this.repayments.set(null); this.data.set(null); this.explanation.set(null);
    this.loading.set(true); this.loadError.set(''); this.entryError.set('');
    this.groupRequest = this.api.group(this.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: data => { this.data.set(data); this.loading.set(false); this.loadEntries(); this.loadRepayments(); },
      error: error => { this.loadError.set(errorMessage(error)); this.loading.set(false); }
    });
  }
  loadRepayments() {
    this.repaymentRequest?.unsubscribe(); this.repayments.set(null); this.repaymentLoading.set(true); this.repaymentError.set('');
    this.repaymentRequest = this.repaymentsApi.explain(this.id, this.userId(), this.repaymentPage()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: data => { this.repayments.set(data); this.repaymentLoading.set(false); }, error: error => { this.repaymentError.set(errorMessage(error)); this.repaymentLoading.set(false); } });
  }
  changeRepaymentPage(repaymentPage: number) { void this.router.navigate(['/groups', this.id, 'balances'], { queryParams: { userId: this.userId(), page: this.page(), repaymentPage } }); }
  loadEntries() {
    this.entryRequest?.unsubscribe(); this.explanation.set(null); this.entryLoading.set(true); this.entryError.set('');
    this.entryRequest = this.api.explain(this.id, this.userId(), this.page()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: explanation => { this.explanation.set(explanation); this.entryLoading.set(false); },
      error: error => { this.entryError.set(errorMessage(error)); this.entryLoading.set(false); }
    });
  }
  choose(userId: number) { void this.router.navigate(['/groups', this.id, 'balances'], { queryParams: { userId, page: 0 } }); }
  changePage(page: number) { void this.router.navigate(['/groups', this.id, 'balances'], { queryParams: { userId: this.userId(), page } }); }
}
