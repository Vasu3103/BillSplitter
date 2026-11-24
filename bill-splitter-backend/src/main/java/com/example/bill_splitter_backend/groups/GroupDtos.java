package com.example.bill_splitter_backend.groups;

import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.List;

public final class GroupDtos {
    private GroupDtos() {}
    public record GroupRequest(@NotBlank @Size(max = 100) String name, @Size(max = 500) String description) {}
    public record InviteRequest(@NotBlank @Email @Size(max = 254) String email) {}
    public record OwnerRequest(@NotNull @Positive Long userId) {}
    public record GroupSummary(Long id, String name, String description, String currency,
        boolean archived, Long ownerId, GroupMember.Role role, long memberCount, Instant createdAt) {}
    public record MemberResponse(Long userId, String name, String email, GroupMember.Role role,
        GroupMember.Status status, Instant joinedAt) {}
    public record InvitationResponse(Long id, Long groupId, String groupName, String currency,
        String inviterName, String inviteeEmail, GroupInvitation.Status status, Instant createdAt) {}
    public record GroupDetail(GroupSummary group, List<MemberResponse> members, List<InvitationResponse> pendingInvitations) {}
}
