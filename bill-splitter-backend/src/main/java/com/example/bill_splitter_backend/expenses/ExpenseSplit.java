package com.example.bill_splitter_backend.expenses;

import com.example.bill_splitter_backend.entity.User;
import com.example.bill_splitter_backend.groups.ExpenseGroup;
import jakarta.persistence.*;
import java.math.BigDecimal;

@Entity @Table(name = "expense_splits")
class ExpenseSplit {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "expense_id", nullable = false) Expense expense;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "group_id", nullable = false) ExpenseGroup group;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "user_id", nullable = false) User user;
    @Column(nullable = false, precision = 12, scale = 2) BigDecimal amount;
    @Column(precision=16,scale=6) BigDecimal splitValue;
    protected ExpenseSplit() {}
    ExpenseSplit(Expense expense, User user, BigDecimal amount) {
        this.expense = expense; this.group = expense.getGroup(); this.user = user; this.amount = amount;
    }
}
