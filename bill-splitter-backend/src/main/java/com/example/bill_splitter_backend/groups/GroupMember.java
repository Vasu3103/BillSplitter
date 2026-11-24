package com.example.bill_splitter_backend.groups;

import com.example.bill_splitter_backend.entity.User;
import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "group_members", uniqueConstraints = @UniqueConstraint(columnNames = {"group_id", "user_id"}))
public class GroupMember {
    public enum Role { OWNER, MEMBER }
    public enum Status { ACTIVE, LEFT, REMOVED }
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false) @JoinColumn(name = "group_id") ExpenseGroup group;
    @ManyToOne(fetch = FetchType.LAZY, optional = false) @JoinColumn(name = "user_id") User user;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 20) Role role;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 20) Status status = Status.ACTIVE;
    @Column(name = "joined_at", nullable = false) Instant joinedAt;

    protected GroupMember() {}
    GroupMember(ExpenseGroup group, User user, Role role) {
        this.group = group; this.user = user; this.role = role; this.joinedAt = Instant.now();
    }
}
