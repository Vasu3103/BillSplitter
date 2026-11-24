import { Component, input, output } from '@angular/core';

@Component({ selector: 'app-confirmation-panel', template: `
  <section role="region" aria-label="Confirm action" class="confirmation">
    <h2>{{ title() }}</h2><p>{{ message() }}</p>
    <div><button type="button" [disabled]="busy()" (click)="confirm.emit()">{{ busy() ? 'Working…' : confirmLabel() }}</button><button type="button" class="secondary" [disabled]="busy()" (click)="cancel.emit()">Cancel</button></div>
  </section>
`, styles: `
  .confirmation { padding: 24px; border: 1px solid #e2c399; background: #fff9ee; border-radius: 16px; margin-bottom: 24px; }
  h2 { margin: 0; font-size: 1.1rem; } div { display: flex; flex-wrap: wrap; gap: 12px; }
  button { width: auto; margin: 0; }
` })
export class ConfirmationPanel {
  readonly title = input.required<string>(); readonly message = input.required<string>();
  readonly confirmLabel = input('Confirm'); readonly busy = input(false);
  readonly confirm = output<void>(); readonly cancel = output<void>();
}
