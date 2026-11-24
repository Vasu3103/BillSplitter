package com.example.bill_splitter_backend.groups;

import com.example.bill_splitter_backend.entity.User;
import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "group_invitations", uniqueConstraints = @UniqueConstraint(columnNames = {"group_id", "invitee_id"}))
public class GroupInvitation {
    public enum Status { PENDING, ACCEPTED, DECLINED, CANCELLED }
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false) @JoinColumn(name = "group_id") ExpenseGroup group;
    @ManyToOne(fetch = FetchType.LAZY, optional = false) @JoinColumn(name = "invitee_id") User invitee;
    @ManyToOne(fetch = FetchType.LAZY, optional = false) @JoinColumn(name = "inviter_id") User inviter;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 20) Status status;
    @Column(name = "created_at", nullable = false) Instant createdAt;
    @Column(name = "responded_at") Instant respondedAt;

    protected GroupInvitation() {}
    GroupInvitation(ExpenseGroup group, User invitee, User inviter) {
        this.group = group; this.invitee = invitee; reopen(inviter);
    }
    void reopen(User inviter) {
        this.inviter = inviter; this.status = Status.PENDING;
        this.createdAt = Instant.now(); this.respondedAt = null;
    }
    void respond(Status status) { this.status = status; this.respondedAt = Instant.now(); }
}
