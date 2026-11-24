package com.example.bill_splitter_backend.expenses;

import com.example.bill_splitter_backend.entity.User;
import com.example.bill_splitter_backend.groups.ExpenseGroup;
import jakarta.persistence.*;
import lombok.Getter;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import static com.example.bill_splitter_backend.expenses.ExpenseDtos.*;

@Entity @Table(name = "expenses") @Getter
public class Expense {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "group_id", nullable = false) ExpenseGroup group;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "payer_id", nullable = false) User payer;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "creator_id", nullable = false) User creator;
    @Column(nullable = false) UUID requestId;
    @Column(nullable = false, length = 200) String description;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 30) Category category;
    @Column(nullable = false, precision = 12, scale = 2) BigDecimal total;
    @Column(nullable = false, length = 3) String currency;
    @Column(nullable = false) LocalDate expenseDate;
    @Column(nullable = false) Instant createdAt;
    @Version @Column(nullable=false) long version;
    @Column(nullable=false) boolean voided;
    @Enumerated(EnumType.STRING) @Column(nullable=false,length=20) SplitMethod splitMethod = SplitMethod.EQUAL;
    @Column(columnDefinition="TEXT") String initialRequest;
    UUID changeKey;
    protected Expense() {}
    Expense(ExpenseGroup group, User payer, User creator, ExpenseRequest r) {
        this.group = group; this.payer = payer; this.creator = creator; requestId = r.requestId();
        description = r.description().strip(); category = r.category(); total = r.total().setScale(2);
        currency = group.getCurrency(); expenseDate = r.expenseDate(); createdAt = Instant.now().truncatedTo(java.time.temporal.ChronoUnit.MICROS);
        splitMethod = r.method();
    }
}
