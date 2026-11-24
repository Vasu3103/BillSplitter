import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize, forkJoin } from 'rxjs';
import { StatePanel } from '../../shared/state-panel';
import { errorMessage } from '../../core/form-errors';
import { GroupInvitation, GroupSummary, GroupsApi } from './groups-api';

@Component({ selector: 'app-groups-page', imports: [StatePanel, ReactiveFormsModule, RouterLink],
  templateUrl: './groups-page.html', styleUrl: './groups-page.css' })
export class GroupsPage implements OnInit {
  private readonly api = inject(GroupsApi);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  readonly groups = signal<GroupSummary[]>([]);
  readonly invitations = signal<GroupInvitation[]>([]);
  readonly loading = signal(false);
  readonly loadError = signal('');
  readonly actionError = signal('');
  readonly notice = signal('');
  readonly busy = signal(false);
  readonly showCreate = signal(false);
  readonly showArchived = signal(false);
  readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(100), Validators.pattern(/\S/)]],
    description: ['', Validators.maxLength(500)]
  });
  ngOnInit(): void { this.load(); }
  visibleGroups() { return this.groups().filter(g => this.showArchived() || !g.archived); }
  load(): void {
    if (this.loading()) return;
    this.loading.set(true); this.loadError.set('');
    forkJoin({ groups: this.api.list(), invitations: this.api.invitations() }).pipe(
      takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false))
    ).subscribe({
      next: result => { this.groups.set(result.groups); this.invitations.set(result.invitations); },
      error: error => this.loadError.set(errorMessage(error))
    });
  }
  create(): void {
    if (this.busy()) return;
    this.form.markAllAsTouched(); if (this.form.invalid) return;
    this.busy.set(true); this.actionError.set(''); this.notice.set('');
    const fields = this.form.getRawValue();
    this.api.create({ name: fields.name.trim(), description: fields.description.trim() }).pipe(
      takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))
    ).subscribe({
      next: result => void this.router.navigate(['/groups', result.group.id]),
      error: error => this.actionError.set(errorMessage(error))
    });
  }
  respond(invite: GroupInvitation, accept: boolean): void {
    if (this.busy() || this.loading()) return;
    this.busy.set(true); this.actionError.set(''); this.notice.set('');
    this.api.respond(invite.id, accept).pipe(
      takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))
    ).subscribe({
      next: () => {
        this.invitations.update(list => list.filter(i => i.id !== invite.id));
        if (accept) void this.router.navigate(['/groups', invite.groupId]);
        else this.notice.set('Invitation declined.');
      },
      error: error => this.actionError.set(errorMessage(error))
    });
  }
}
