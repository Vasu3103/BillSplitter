import { Component, input, output } from '@angular/core';

@Component({
  selector: 'app-state-panel',
  template: `
    <section class="state" [class.failure]="kind() === 'error'"
      [attr.role]="kind() === 'error' ? 'alert' : kind() === 'loading' ? 'status' : null"
      [attr.aria-busy]="kind() === 'loading' ? 'true' : null">
      <h2>{{ title() }}</h2>
      <p>{{ message() }}</p>
      @if (actionLabel()) {
        <button type="button" (click)="action.emit()">{{ actionLabel() }}</button>
      }
      <ng-content />
    </section>
  `,
  styles: `
    .state { padding: 28px; background: white; border: 1px solid #dbe5e4; border-radius: 16px; }
    h2 { font-size: 1.1rem; margin: 0 0 8px; }
    p { color: #526b67; margin: 0; }
    .failure { border-color: #e7b7b3; background: #fff0ef; }
    .failure p { color: #922b27; }
    button { width: auto; }
  `
})
export class StatePanel {
  readonly kind = input<'empty' | 'loading' | 'error'>('empty');
  readonly title = input.required<string>();
  readonly message = input.required<string>();
  readonly actionLabel = input('');
  readonly action = output<void>();
}
