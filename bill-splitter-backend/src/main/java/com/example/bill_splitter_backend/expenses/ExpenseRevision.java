package com.example.bill_splitter_backend.expenses;

import com.example.bill_splitter_backend.entity.User;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity @Table(name="expense_revisions")
class ExpenseRevision {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) Long id;
    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="expense_id",nullable=false) Expense expense;
    @Column(nullable=false) long version;
    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="actor_id",nullable=false) User actor;
    @Column(nullable=false,length=20) String action;
    @Column(nullable=false,length=500) String reason;
    @Column(nullable=false) Instant occurredAt;
    UUID requestId;
    @Column(columnDefinition="TEXT") String requestPayload;
    @Column(nullable=false,columnDefinition="TEXT") String snapshot;
    @Column(nullable=false,length=200) String description;
    @Column(nullable=false,length=30) String category;
    @Column(nullable=false,precision=12,scale=2) BigDecimal amount;
    @Column(nullable=false,length=3) String currency;
    @Column(nullable=false) Long payerId;
    protected ExpenseRevision() {}
}
