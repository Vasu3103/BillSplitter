package com.example.bill_splitter_backend.expenses;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.Query;

interface ExpenseRepository extends JpaRepository<Expense, Long> {
    @Query("select e.group.id from Expense e where e.id=:id") Long groupId(Long id);
    Optional<Expense> findByCreatorIdAndRequestId(Long creatorId, UUID requestId);
    @EntityGraph(attributePaths = {"group", "payer", "creator"})
    Page<Expense> findByGroupId(Long groupId, Pageable pageable);
    @Query("select sum(e.total) from Expense e where e.voided = false and e.group.id = :groupId and e.payer.id = :userId")
    BigDecimal paid(Long groupId, Long userId);
    @Query("select e.payer.id as id, sum(e.total) as amount from Expense e where e.voided = false and e.group.id = :groupId group by e.payer.id")
    List<MoneyProjection> paidByMember(Long groupId);
    @Query("select e.group.id as id, sum(e.total) as amount from Expense e, GroupMember m where e.voided = false and m.group.id = e.group.id and m.user.id = :userId and m.status = com.example.bill_splitter_backend.groups.GroupMember.Status.ACTIVE and e.payer.id = :userId group by e.group.id")
    List<MoneyProjection> accountPayments(Long userId);
    interface Entry { Expense getExpense(); BigDecimal getShare(); }
    @Query(value = "select e as expense, coalesce(s.amount, 0) as share from Expense e left join ExpenseSplit s on s.expense.id = e.id and s.user.id = :userId where e.voided = false and e.group.id = :groupId and (e.payer.id = :userId or s.id is not null) order by e.expenseDate desc, e.id desc",
        countQuery = "select count(e) from Expense e left join ExpenseSplit s on s.expense.id = e.id and s.user.id = :userId where e.voided = false and e.group.id = :groupId and (e.payer.id = :userId or s.id is not null)")
    Page<Entry> contributions(Long groupId, Long userId, Pageable pageable);
}
