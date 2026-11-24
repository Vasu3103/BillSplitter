import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize, Observable, Subscription } from 'rxjs';
import { AuthService } from '../../services/auth';
import { errorMessage } from '../../core/form-errors';
import { StatePanel } from '../../shared/state-panel';
import { ConfirmationPanel } from '../../shared/confirmation-panel';
import { GroupDetail, GroupMember, GroupsApi } from './groups-api';

interface Confirmation {
  type: 'archive' | 'leave' | 'remove' | 'transfer'; userId?: number;
  title: string; message: string; label: string;
}

@Component({ selector: 'app-group-detail-page',
  imports: [ReactiveFormsModule, RouterLink, StatePanel, ConfirmationPanel],
  templateUrl: './group-detail-page.html', styleUrl: './group-detail-page.css' })
export class GroupDetailPage implements OnInit {
  private readonly api = inject(GroupsApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  readonly auth = inject(AuthService);
  private groupId = 0;
  private loadSubscription?: Subscription;
  private mutationSubscription?: Subscription;
  readonly detail = signal<GroupDetail | null>(null);
  readonly loading = signal(false);
  readonly loadError = signal('');
  readonly actionError = signal('');
  readonly notice = signal('');
  readonly busy = signal(false);
  readonly showEdit = signal(false);
  readonly confirmation = signal<Confirmation | null>(null);
  readonly isOwner = computed(() => this.detail()?.group.role === 'OWNER');
  readonly activeMembers = computed(() => this.detail()?.members.filter(m => m.status === 'ACTIVE') ?? []);
  readonly pastMembers = computed(() => this.detail()?.members.filter(m => m.status !== 'ACTIVE') ?? []);
  private readonly fb = inject(FormBuilder);
  readonly editForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(100), Validators.pattern(/\S/)]],
    description: ['', Validators.maxLength(500)]
  });
  readonly inviteForm = this.fb.nonNullable.group({ email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]] });

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.mutationSubscription?.unsubscribe();
      this.groupId = Number(params.get('id'));
      this.confirmation.set(null); this.actionError.set(''); this.notice.set('');
      this.load();
    });
  }
  load(): void {
    this.loadSubscription?.unsubscribe();
    this.detail.set(null); this.loading.set(true); this.loadError.set('');
    if (!Number.isSafeInteger(this.groupId) || this.groupId <= 0) {
      this.loadError.set('Group not found.'); this.loading.set(false); return;
    }
    this.loadSubscription = this.api.detail(this.groupId).pipe(
      takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false))
    ).subscribe({ next: result => this.apply(result), error: error => this.loadError.set(errorMessage(error)) });
  }
  private apply(result: GroupDetail): void {
    this.detail.set(result); this.editForm.reset({ name: result.group.name, description: result.group.description });
    this.showEdit.set(false);
  }
  update(): void {
    this.editForm.markAllAsTouched(); if (this.editForm.invalid || this.busy()) return;
    const fields = this.editForm.getRawValue();
    this.run(this.api.update(this.groupId, { name: fields.name.trim(), description: fields.description.trim() }), result => {
      this.apply(result); this.notice.set('Group details saved.');
    });
  }
  invite(): void {
    this.inviteForm.markAllAsTouched(); if (this.inviteForm.invalid || this.busy()) return;
    this.run(this.api.invite(this.groupId, this.inviteForm.getRawValue().email.trim()), result => {
      this.detail.update(d => d ? { ...d, pendingInvitations: [...d.pendingInvitations, result] } : d);
      this.inviteForm.reset(); this.notice.set('Invitation sent. Your friend can accept it on their Groups page.');
    });
  }
  ask(type: Confirmation['type'], member?: GroupMember): void {
    const choices: Record<Confirmation['type'], Omit<Confirmation, 'type' | 'userId'>> = {
      archive: { title: 'Archive this group?', message: 'The group will remain visible in archived groups. Its details and memberships will become read-only, and pending invitations will be cancelled.', label: 'Archive group' },
      leave: { title: 'Leave this group?', message: 'You will lose access to this group. The owner can invite you again later.', label: 'Leave group' },
      remove: { title: `Remove ${member?.name}?`, message: 'They will lose group access. Their membership history will be kept, and you can invite them again later.', label: 'Remove member' },
      transfer: { title: `Make ${member?.name} the owner?`, message: 'They will manage this group and its invitations. You will become a regular member.', label: 'Transfer ownership' }
    };
    this.confirmation.set({ type, userId: member?.userId, ...choices[type] }); this.actionError.set('');
  }
  confirm(): void {
    const confirmation = this.confirmation(); if (!confirmation || this.busy()) return;
    if (confirmation.type === 'archive') this.run(this.api.archive(this.groupId), result => {
      this.apply(result); this.notice.set('Group archived.');
    });
    if (confirmation.type === 'leave') this.run(this.api.leave(this.groupId), () => void this.router.navigate(['/groups']));
    if (confirmation.type === 'remove' && confirmation.userId) this.run(this.api.remove(this.groupId, confirmation.userId), () => {
      this.notice.set('Member removed.'); this.load();
    });
    if (confirmation.type === 'transfer' && confirmation.userId) this.run(this.api.transfer(this.groupId, confirmation.userId), result => {
      this.apply(result); this.notice.set('Ownership transferred. You are now a member.');
    });
  }
  private run<T>(request: Observable<T>, success: (result: T) => void): void {
    if (this.busy()) return;
    this.busy.set(true); this.actionError.set(''); this.notice.set('');
    this.mutationSubscription = request.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))).subscribe({
      next: result => { this.confirmation.set(null); success(result); },
      error: error => this.actionError.set(errorMessage(error))
    });
  }
}
