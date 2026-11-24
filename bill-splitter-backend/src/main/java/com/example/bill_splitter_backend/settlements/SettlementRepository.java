package com.example.bill_splitter_backend.settlements;

import java.math.BigDecimal;
import java.util.*;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.domain.*;

interface SettlementRepository extends JpaRepository<Settlement, Long> {
    Optional<Settlement> findBySenderIdAndRequestId(Long senderId, UUID requestId);
    @Query("select s.group.id from Settlement s where s.id=:id") Optional<Long> groupId(Long id);
    @EntityGraph(attributePaths={"sender","recipient"}) Page<Settlement> findByGroupId(Long groupId, Pageable page);
    interface Amount { Long getId(); BigDecimal getAmount(); }
    @Query("select s.sender.id as id, sum(s.amount) as amount from Settlement s where s.group.id=:groupId and s.status=com.example.bill_splitter_backend.settlements.SettlementDtos.Status.CONFIRMED group by s.sender.id")
    List<Amount> sentByMember(Long groupId);
    @Query("select s.recipient.id as id, sum(s.amount) as amount from Settlement s where s.group.id=:groupId and s.status=com.example.bill_splitter_backend.settlements.SettlementDtos.Status.CONFIRMED group by s.recipient.id")
    List<Amount> receivedByMember(Long groupId);
    @Query("select s.group.id as id, sum(s.amount) as amount from Settlement s, GroupMember m where m.group.id=s.group.id and m.user.id=:userId and m.status=com.example.bill_splitter_backend.groups.GroupMember.Status.ACTIVE and s.sender.id=:userId and s.status=com.example.bill_splitter_backend.settlements.SettlementDtos.Status.CONFIRMED group by s.group.id")
    List<Amount> accountSent(Long userId);
    @Query("select s.group.id as id, sum(s.amount) as amount from Settlement s, GroupMember m where m.group.id=s.group.id and m.user.id=:userId and m.status=com.example.bill_splitter_backend.groups.GroupMember.Status.ACTIVE and s.recipient.id=:userId and s.status=com.example.bill_splitter_backend.settlements.SettlementDtos.Status.CONFIRMED group by s.group.id")
    List<Amount> accountReceived(Long userId);
    @Query("select sum(s.amount) from Settlement s where s.group.id=:groupId and s.sender.id=:userId and s.status=com.example.bill_splitter_backend.settlements.SettlementDtos.Status.CONFIRMED") BigDecimal sent(Long groupId, Long userId);
    @Query("select sum(s.amount) from Settlement s where s.group.id=:groupId and s.recipient.id=:userId and s.status=com.example.bill_splitter_backend.settlements.SettlementDtos.Status.CONFIRMED") BigDecimal received(Long groupId, Long userId);
    @Query("select count(s) from Settlement s where s.group.id=:groupId and (s.sender.id=:userId or s.recipient.id=:userId) and s.status=com.example.bill_splitter_backend.settlements.SettlementDtos.Status.PENDING") long pendingForMember(Long groupId, Long userId);
    @Query("select sum(s.amount) from Settlement s where s.group.id=:groupId and s.status=com.example.bill_splitter_backend.settlements.SettlementDtos.Status.PENDING") BigDecimal pendingAmount(Long groupId);
    long countByGroupIdAndStatus(Long groupId, SettlementDtos.Status status);
    @EntityGraph(attributePaths={"sender","recipient"})
    @Query("select s from Settlement s where s.group.id=:groupId and (s.sender.id=:userId or s.recipient.id=:userId) and s.status=com.example.bill_splitter_backend.settlements.SettlementDtos.Status.CONFIRMED order by s.settlementDate desc,s.id desc")
    Page<Settlement> confirmedEntries(Long groupId, Long userId, Pageable page);
}
