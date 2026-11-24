package com.example.bill_splitter_backend.expenses;

import java.math.BigDecimal;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

interface SplitRepository extends JpaRepository<ExpenseSplit, Long> {
    @Query("select s from ExpenseSplit s join fetch s.user where s.expense.id = :id order by s.user.id")
    List<ExpenseSplit> forExpense(Long id);
    @Query("select sum(s.amount) from ExpenseSplit s where s.expense.voided = false and s.group.id = :groupId and s.user.id = :userId")
    BigDecimal allocated(Long groupId, Long userId);
    @Query("select s.user.id as id, sum(s.amount) as amount from ExpenseSplit s where s.expense.voided = false and s.group.id = :groupId group by s.user.id")
    List<MoneyProjection> allocatedByMember(Long groupId);
    @Query("select s.group.id as id, sum(s.amount) as amount from ExpenseSplit s, GroupMember m where s.expense.voided = false and m.group.id = s.group.id and m.user.id = :userId and m.status = com.example.bill_splitter_backend.groups.GroupMember.Status.ACTIVE and s.user.id = :userId group by s.group.id")
    List<MoneyProjection> accountShares(Long userId);
}
