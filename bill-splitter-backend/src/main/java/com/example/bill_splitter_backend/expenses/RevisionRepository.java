package com.example.bill_splitter_backend.expenses;
import java.util.*;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.*;
interface RevisionRepository extends JpaRepository<ExpenseRevision,Long> {
    Optional<ExpenseRevision> findByExpenseIdAndRequestId(Long id,UUID requestId);
    boolean existsByExpenseIdAndVersion(Long id,long version);
    @EntityGraph(attributePaths="actor")
    Page<ExpenseRevision> findByExpenseId(Long id,Pageable page);
}
