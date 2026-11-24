import { Routes } from '@angular/router';
import { LoginComponent } from './login/login';
import { RegisterComponent } from './register/register';
import { AppShell } from './core/layout/app-shell';
import { authGuard, guestGuard } from './core/auth-guard';
export const routes: Routes = [
  { path: 'login', component: LoginComponent, canActivate: [guestGuard] },
  { path: 'register', component: RegisterComponent, canActivate: [guestGuard] },
  {
    path: '', component: AppShell, canActivate: [authGuard], canActivateChild: [authGuard],
    children: [
      { path: 'dashboard', title: 'Dashboard | BillSplitter', loadComponent: () => import('./features/dashboard/dashboard').then(m => m.Dashboard) },
      { path: 'groups', title: 'Groups | BillSplitter', loadComponent: () => import('./features/groups/groups-page').then(m => m.GroupsPage) },
      { path: 'groups/:id/expenses/new', title: 'Add expense | BillSplitter', loadComponent: () => import('./features/expenses/expense-form-page').then(m => m.ExpenseFormPage) },
      { path: 'groups/:id/balances', title: 'Balances | BillSplitter', loadComponent: () => import('./features/expenses/group-balances-page').then(m => m.GroupBalancesPage) },
      { path: 'groups/:id/repayments', title: 'Repayments | BillSplitter', loadComponent: () => import('./features/settlements/repayments-page').then(m => m.RepaymentsPage) },
      { path: 'settlements/:id', title: 'Repayment | BillSplitter', loadComponent: () => import('./features/settlements/settlement-detail-page').then(m => m.SettlementDetailPage) },
      { path: 'groups/:id', title: 'Group | BillSplitter', loadComponent: () => import('./features/groups/group-detail-page').then(m => m.GroupDetailPage) },
      { path: 'expenses', title: 'Expenses | BillSplitter', loadComponent: () => import('./features/expenses/expenses-page').then(m => m.ExpensesPage) },
      { path: 'expenses/:id', title: 'Expense | BillSplitter', loadComponent: () => import('./features/expenses/expense-detail-page').then(m => m.ExpenseDetailPage) },
      { path: 'expenses/:expenseId/edit', title: 'Edit expense | BillSplitter', loadComponent: () => import('./features/expenses/expense-form-page').then(m => m.ExpenseFormPage) },
      { path: 'activity', title: 'Activity | BillSplitter', loadComponent: () => import('./features/activity/activity-page').then(m => m.ActivityPage) },
      { path: 'account', title: 'Account | BillSplitter', loadComponent: () => import('./features/account/account-page').then(m => m.AccountPage) },
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' }
    ]
  },
  { path: '**', redirectTo: 'dashboard' }
];
