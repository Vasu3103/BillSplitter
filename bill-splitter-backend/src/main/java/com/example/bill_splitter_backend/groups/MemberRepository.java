package com.example.bill_splitter_backend.groups;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.*;

interface MemberRepository extends JpaRepository<GroupMember, Long> {
    @EntityGraph(attributePaths = "group")
    Optional<GroupMember> findByGroupIdAndUserId(Long groupId, Long userId);
    long countByGroupIdAndStatus(Long groupId, GroupMember.Status status);
    @Query("select m from GroupMember m join fetch m.group g where m.user.id = :userId and m.status = 'ACTIVE' order by g.createdAt desc, g.id desc")
    List<GroupMember> activeGroups(Long userId);
    @Query("select m from GroupMember m join fetch m.user where m.group.id = :groupId order by m.joinedAt, m.id")
    List<GroupMember> groupMembers(Long groupId);
}
