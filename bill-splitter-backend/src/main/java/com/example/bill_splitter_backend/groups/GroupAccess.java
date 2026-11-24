package com.example.bill_splitter_backend.groups;

import com.example.bill_splitter_backend.entity.User;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/** Expense writes share the group lock used by membership and archive changes. */
@Service
public class GroupAccess {
    private final GroupRepository groups;
    private final MemberRepository members;
    public GroupAccess(GroupRepository groups, MemberRepository members) { this.groups = groups; this.members = members; }
    public ExpenseGroup requireMember(Long id, User user) {
        return members.findByGroupIdAndUserId(id, user.getId())
            .filter(m -> m.status == GroupMember.Status.ACTIVE).map(m -> m.group)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Group not found"));
    }
    public ExpenseGroup lockForMember(Long id, User user) {
        var group = groups.lockById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Group not found"));
        requireMember(id, user);
        return group;
    }
    public List<User> activeUsers(Long id) {
        return members.groupMembers(id).stream().filter(m -> m.status == GroupMember.Status.ACTIVE).map(m -> m.user).toList();
    }
    public record LedgerMember(Long userId, String name, String status) {}
    public List<LedgerMember> ledgerMembers(Long id) {
        return members.groupMembers(id).stream().map(m -> new LedgerMember(m.user.getId(), m.user.getName(), m.status.name())).toList();
    }
    public List<ExpenseGroup> activeGroups(User user) {
        return members.activeGroups(user.getId()).stream().map(m -> m.group).toList();
    }
}
