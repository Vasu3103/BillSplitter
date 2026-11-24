import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { GroupDetailPage } from './group-detail-page';
import { GroupDetail, GroupsApi } from './groups-api';
import { AuthService } from '../../services/auth';

describe('Group detail page', () => {
  let data: GroupDetail;
  const api = { detail: vi.fn(), invite: vi.fn(), update: vi.fn(), archive: vi.fn(), remove: vi.fn(), transfer: vi.fn(), leave: vi.fn() };
  beforeEach(() => {
    data = { group: { id: 2, name: 'Trip', description: 'Friends', currency: 'INR', archived: false, ownerId: 1, role: 'OWNER', memberCount: 2, createdAt: '' },
      members: [
        { userId: 1, name: 'Owner', email: 'owner@example.com', role: 'OWNER', status: 'ACTIVE', joinedAt: '' },
        { userId: 3, name: 'Friend', email: 'friend@example.com', role: 'MEMBER', status: 'ACTIVE', joinedAt: '' }
      ], pendingInvitations: [] };
    Object.values(api).forEach(fn => fn.mockReset()); api.detail.mockReturnValue(of(data));
    TestBed.configureTestingModule({ imports: [GroupDetailPage], providers: [provideRouter([]),
      { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: '2' })) } },
      { provide: AuthService, useValue: { profile: signal({ id: 1, name: 'Owner', email: 'owner@example.com' }) } },
      { provide: GroupsApi, useValue: api }
    ] });
  });
  function fixture() { const result = TestBed.createComponent(GroupDetailPage); result.detectChanges(); return result; }

  it('only submits valid invitations and retains fields after a server error', () => {
    const result = fixture(); const page = result.componentInstance;
    page.invite(); expect(api.invite).not.toHaveBeenCalled();
    page.inviteForm.setValue({ email: 'missing@example.com' });
    api.invite.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404, error: { message: 'No registered account found' } })));
    page.invite(); result.detectChanges();
    expect(page.inviteForm.getRawValue().email).toBe('missing@example.com');
    expect(result.nativeElement.querySelector('[role="alert"]').textContent).toContain('No registered account');
    expect(page.busy()).toBe(false);
  });

  it('adds pending invitations without increasing membership', () => {
    const result = fixture(); const page = result.componentInstance;
    api.invite.mockReturnValue(of({ id: 6, inviteeEmail: 'other@example.com', status: 'PENDING' }));
    page.inviteForm.setValue({ email: 'other@example.com' }); page.invite(); result.detectChanges();
    expect(page.detail()?.group.memberCount).toBe(2);
    expect(result.nativeElement.textContent).toContain('other@example.com');
    expect(page.inviteForm.pristine).toBe(true);
  });

  it('requires confirmation before archive and makes the result read-only', () => {
    const result = fixture(); const page = result.componentInstance;
    page.ask('archive'); result.detectChanges();
    expect(api.archive).not.toHaveBeenCalled();
    api.archive.mockReturnValue(of({ ...data, group: { ...data.group, archived: true } }));
    result.nativeElement.querySelector('app-confirmation-panel button').click(); result.detectChanges();
    expect(api.archive).toHaveBeenCalledWith(2);
    expect(result.nativeElement.querySelector('#invite-email')).toBeNull();
    expect(result.nativeElement.querySelector('.settings')).toBeNull();
    expect(result.nativeElement.textContent).toContain('read-only');
  });

  it('updates permissions after ownership transfer', () => {
    const result = fixture(); const page = result.componentInstance;
    api.transfer.mockReturnValue(of({ ...data, group: { ...data.group, ownerId: 3, role: 'MEMBER' },
      members: data.members.map(m => ({ ...m, role: m.userId === 3 ? 'OWNER' : 'MEMBER' })) }));
    page.ask('transfer', data.members[1]); page.confirm(); result.detectChanges();
    expect(api.transfer).toHaveBeenCalledWith(2, 3);
    expect(result.nativeElement.querySelector('#invite-email')).toBeNull();
    expect(result.nativeElement.textContent).toContain('Leave group');
  });

  it('hides owner controls for ordinary members', () => {
    api.detail.mockReturnValue(of({ ...data, group: { ...data.group, role: 'MEMBER' } }));
    const result = fixture();
    expect(result.nativeElement.querySelector('#invite-email')).toBeNull();
    expect(result.nativeElement.querySelector('.member-actions')).toBeNull();
    expect(result.nativeElement.querySelector('.settings')).toBeNull();
  });

  it('renders denied access without leaking any group details and supports retry', () => {
    api.detail.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404, error: { message: 'Group not found' } })));
    const result = fixture();
    expect(result.nativeElement.textContent).toContain('Group not found');
    expect(result.nativeElement.textContent).not.toContain('owner@example.com');
    api.detail.mockReturnValue(of(data)); result.nativeElement.querySelector('app-state-panel button').click(); result.detectChanges();
    expect(result.nativeElement.querySelector('h1').textContent).toBe('Trip');
  });
});
