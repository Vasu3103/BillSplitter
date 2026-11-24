import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { provideRouter, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { GroupsPage } from './groups-page';
import { GroupsApi, GroupDetail, GroupInvitation } from './groups-api';

describe('Groups page', () => {
  const invite: GroupInvitation = { id: 4, groupId: 2, groupName: 'Trip', currency: 'INR', inviterName: 'Friend', inviteeEmail: 'test@example.com', status: 'PENDING', createdAt: '' };
  const api = { list: vi.fn(), invitations: vi.fn(), create: vi.fn(), respond: vi.fn() };
  beforeEach(() => {
    Object.values(api).forEach(fn => fn.mockReset());
    api.list.mockReturnValue(of([])); api.invitations.mockReturnValue(of([invite]));
    TestBed.configureTestingModule({ imports: [GroupsPage], providers: [provideRouter([]), { provide: GroupsApi, useValue: api }] });
  });
  function createFixture() { const fixture = TestBed.createComponent(GroupsPage); fixture.detectChanges(); return fixture; }

  it('validates group name and sends trimmed fields before opening the created group', () => {
    const fixture = createFixture(); const page = fixture.componentInstance;
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    page.create(); expect(api.create).not.toHaveBeenCalled();
    page.form.setValue({ name: '   ', description: '' }); page.create(); expect(api.create).not.toHaveBeenCalled();
    api.create.mockReturnValue(of({ group: { id: 12 } } as GroupDetail));
    page.form.setValue({ name: ' Trip ', description: ' Friends ' }); page.create();
    expect(api.create).toHaveBeenCalledWith({ name: 'Trip', description: 'Friends' });
    expect(navigate).toHaveBeenCalledWith(['/groups', 12]);
  });

  it('opens accepted groups and removes declined invitations without granting access', () => {
    const fixture = createFixture(); const page = fixture.componentInstance;
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    api.respond.mockReturnValue(of({ ...invite, status: 'DECLINED' }));
    page.respond(invite, false);
    expect(page.invitations()).toEqual([]); expect(navigate).not.toHaveBeenCalled();
    expect(page.notice()).toContain('declined');
    api.respond.mockReturnValue(of({ ...invite, status: 'ACCEPTED' }));
    page.respond(invite, true);
    expect(api.respond).toHaveBeenLastCalledWith(invite.id, true);
    expect(navigate).toHaveBeenCalledWith(['/groups', invite.groupId]);
  });

  it('preserves failed invitations for refresh and shows the server conflict', () => {
    const fixture = createFixture(); const page = fixture.componentInstance;
    api.respond.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { message: 'Invitation cancelled' } })));
    page.respond(invite, true); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('Invitation cancelled');
    expect(page.invitations()).toEqual([invite]); expect(page.busy()).toBe(false);
  });

  it('shows a loading state and allows retry after list failure', () => {
    const response = new Subject<never[]>(); api.list.mockReturnValue(response);
    const fixture = createFixture();
    expect(fixture.nativeElement.querySelector('[role="status"]').textContent).toContain('Loading');
    response.error(new HttpErrorResponse({ status: 0 })); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('Cannot reach');
    api.list.mockReturnValue(of([]));
    fixture.nativeElement.querySelector('app-state-panel button').click(); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No groups to show');
  });

  it('hides archived groups until requested', () => {
    api.list.mockReturnValue(of([{ id: 2, name: 'Archived trip', archived: true, role: 'OWNER', memberCount: 1, currency: 'INR' }]));
    const fixture = createFixture();
    expect(fixture.nativeElement.querySelector('.group-card')).toBeNull();
    fixture.nativeElement.querySelector('.checkbox input').click(); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.group-card').textContent).toContain('Archived trip');
  });

  it('ignores a late response after leaving the page', () => {
    const response = new Subject<GroupInvitation>(); api.respond.mockReturnValue(response);
    const fixture = createFixture();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.componentInstance.respond(invite, true); fixture.destroy(); response.next(invite);
    expect(navigate).not.toHaveBeenCalled();
  });
});
