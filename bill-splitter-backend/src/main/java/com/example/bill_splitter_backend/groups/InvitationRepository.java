package com.example.bill_splitter_backend.groups;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.*;

interface InvitationRepository extends JpaRepository<GroupInvitation, Long> {
    Optional<GroupInvitation> findByGroupIdAndInviteeId(Long groupId, Long inviteeId);
    @Query("select i.group.id from GroupInvitation i where i.id = :id and i.invitee.id = :userId")
    Optional<Long> authorizedGroupId(Long id, Long userId);
    @Query("select i from GroupInvitation i join fetch i.group join fetch i.inviter join fetch i.invitee where i.invitee.id = :userId and i.status = 'PENDING' and i.group.archived = false order by i.createdAt desc, i.id desc")
    List<GroupInvitation> incoming(Long userId);
    @Query("select i from GroupInvitation i join fetch i.invitee join fetch i.inviter where i.group.id = :groupId and i.status = 'PENDING' order by i.createdAt, i.id")
    List<GroupInvitation> pendingForGroup(Long groupId);
}
