package com.example.bill_splitter_backend.groups;

import com.example.bill_splitter_backend.entity.User;
import com.example.bill_splitter_backend.repository.UserRepository;
import java.util.List;
import java.util.Locale;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import static com.example.bill_splitter_backend.groups.GroupDtos.*;

@Service
@Transactional(readOnly = true)
public class GroupService {
    private final GroupRepository groups;
    private final MemberRepository members;
    private final InvitationRepository invitations;
    private final UserRepository users;
    private final com.example.bill_splitter_backend.expenses.ExpenseLedger ledger;

    public GroupService(GroupRepository groups, MemberRepository members, InvitationRepository invitations, UserRepository users,
        com.example.bill_splitter_backend.expenses.ExpenseLedger ledger) {
        this.groups = groups; this.members = members; this.invitations = invitations; this.users = users;
        this.ledger = ledger;
    }

    public List<GroupSummary> list(User user) {
        return members.activeGroups(user.getId()).stream().map(m -> summary(m.group, m)).toList();
    }

    public GroupDetail detail(Long id, User user) {
        var member = requireMember(id, user);
        return detail(member.group, member);
    }

    @Transactional
    public GroupDetail create(GroupRequest request, User user) {
        var group = groups.save(new ExpenseGroup(request.name().strip(), description(request), user));
        var member = members.save(new GroupMember(group, user, GroupMember.Role.OWNER));
        return detail(group, member);
    }

    @Transactional
    public GroupDetail update(Long id, GroupRequest request, User user) {
        var group = lockGroup(id);
        var owner = requireOwner(id, user);
        requireOpen(group);
        group.name = request.name().strip(); group.description = description(request);
        return detail(group, owner);
    }

    @Transactional
    public GroupDetail archive(Long id, User user) {
        var group = lockGroup(id);
        var owner = requireOwner(id, user);
        group.archived = true;
        invitations.pendingForGroup(id).forEach(i -> i.respond(GroupInvitation.Status.CANCELLED));
        return detail(group, owner);
    }

    @Transactional
    public InvitationResponse invite(Long id, InviteRequest request, User user) {
        var group = lockGroup(id);
        requireOwner(id, user); requireOpen(group);
        var invitee = users.findByEmailIgnoreCase(request.email().strip().toLowerCase(Locale.ROOT))
            .orElseThrow(() -> error(HttpStatus.NOT_FOUND, "No registered account found for that email"));
        var membership = members.findByGroupIdAndUserId(id, invitee.getId());
        if (membership.isPresent() && membership.get().status == GroupMember.Status.ACTIVE)
            throw error(HttpStatus.CONFLICT, "This account is already a member");
        var existing = invitations.findByGroupIdAndInviteeId(id, invitee.getId());
        if (existing.isPresent() && existing.get().status == GroupInvitation.Status.PENDING)
            throw error(HttpStatus.CONFLICT, "An invitation is already pending for this account");
        var invitation = existing.orElseGet(() -> new GroupInvitation(group, invitee, user));
        invitation.reopen(user);
        return invitation(invitations.save(invitation));
    }

    public List<InvitationResponse> incoming(User user) {
        return invitations.incoming(user.getId()).stream().map(this::invitation).toList();
    }

    @Transactional
    public InvitationResponse respond(Long id, User user, boolean accept) {
        // Resolve only the group ID first: do not cache invitation state before the group lock.
        Long groupId = invitations.authorizedGroupId(id, user.getId())
            .orElseThrow(() -> error(HttpStatus.NOT_FOUND, "Invitation not found"));
        var group = lockGroup(groupId);
        var invite = invitations.findById(id).orElseThrow();
        var desired = accept ? GroupInvitation.Status.ACCEPTED : GroupInvitation.Status.DECLINED;
        if (invite.status == desired) return invitation(invite); // Safe response retry; no membership resurrection.
        if (invite.status != GroupInvitation.Status.PENDING)
            throw error(HttpStatus.CONFLICT, "This invitation has already been answered or cancelled");
        requireOpen(group);
        if (accept) {
            var member = members.findByGroupIdAndUserId(groupId, user.getId())
                .orElseGet(() -> new GroupMember(group, user, GroupMember.Role.MEMBER));
            member.status = GroupMember.Status.ACTIVE;
            member.role = GroupMember.Role.MEMBER;
            members.save(member);
        }
        invite.respond(desired);
        return invitation(invite);
    }

    @Transactional
    public void leave(Long id, User user) {
        var group = lockGroup(id);
        var member = requireMember(id, user);
        requireOpen(group);
        if (member.role == GroupMember.Role.OWNER)
            throw error(HttpStatus.CONFLICT, "Transfer ownership before leaving the group");
        ledger.requireZeroBalance(id, user.getId());
        member.status = GroupMember.Status.LEFT;
    }

    @Transactional
    public void remove(Long id, Long userId, User user) {
        var group = lockGroup(id);
        requireOwner(id, user); requireOpen(group);
        var member = members.findByGroupIdAndUserId(id, userId)
            .filter(m -> m.status == GroupMember.Status.ACTIVE)
            .orElseThrow(() -> error(HttpStatus.NOT_FOUND, "Active member not found"));
        if (member.role == GroupMember.Role.OWNER)
            throw error(HttpStatus.CONFLICT, "Transfer ownership before leaving the group");
        ledger.requireZeroBalance(id, userId);
        member.status = GroupMember.Status.REMOVED;
    }

    @Transactional
    public GroupDetail transfer(Long id, OwnerRequest request, User user) {
        var group = lockGroup(id);
        var owner = requireOwner(id, user); requireOpen(group);
        var next = members.findByGroupIdAndUserId(id, request.userId())
            .filter(m -> m.status == GroupMember.Status.ACTIVE)
            .orElseThrow(() -> error(HttpStatus.BAD_REQUEST, "Choose an active group member"));
        if (next.user.getId().equals(user.getId())) return detail(group, owner);
        owner.role = GroupMember.Role.MEMBER;
        next.role = GroupMember.Role.OWNER;
        group.owner = next.user;
        return detail(group, owner);
    }

    private ExpenseGroup lockGroup(Long id) {
        return groups.lockById(id).orElseThrow(() -> error(HttpStatus.NOT_FOUND, "Group not found"));
    }
    private GroupMember requireMember(Long id, User user) {
        return members.findByGroupIdAndUserId(id, user.getId())
            .filter(m -> m.status == GroupMember.Status.ACTIVE)
            .orElseThrow(() -> error(HttpStatus.NOT_FOUND, "Group not found"));
    }
    private GroupMember requireOwner(Long id, User user) {
        var member = requireMember(id, user);
        if (member.role != GroupMember.Role.OWNER) throw error(HttpStatus.FORBIDDEN, "Only the group owner can do this");
        return member;
    }
    private void requireOpen(ExpenseGroup group) {
        if (group.isArchived()) throw error(HttpStatus.CONFLICT, "This group is archived and cannot be changed");
    }
    private String description(GroupRequest request) { return request.description() == null ? "" : request.description().strip(); }
    private GroupSummary summary(ExpenseGroup g, GroupMember m) {
        return new GroupSummary(g.getId(), g.getName(), g.getDescription(), g.getCurrency(), g.isArchived(), g.getOwner().getId(),
            m.role, members.countByGroupIdAndStatus(g.getId(), GroupMember.Status.ACTIVE), g.getCreatedAt());
    }
    private GroupDetail detail(ExpenseGroup group, GroupMember current) {
        var roster = members.groupMembers(group.getId()).stream()
            .map(m -> new MemberResponse(m.user.getId(), m.user.getName(), m.user.getEmail(), m.role, m.status, m.joinedAt)).toList();
        var pending = current.role == GroupMember.Role.OWNER ? invitations.pendingForGroup(group.getId()).stream().map(this::invitation).toList() : List.<InvitationResponse>of();
        return new GroupDetail(summary(group, current), roster, pending);
    }
    private InvitationResponse invitation(GroupInvitation i) {
        return new InvitationResponse(i.id, i.group.getId(), i.group.getName(), i.group.getCurrency(),
            i.inviter.getName(), i.invitee.getEmail(), i.status, i.createdAt);
    }
    private ResponseStatusException error(HttpStatus status, String message) { return new ResponseStatusException(status, message); }
}
