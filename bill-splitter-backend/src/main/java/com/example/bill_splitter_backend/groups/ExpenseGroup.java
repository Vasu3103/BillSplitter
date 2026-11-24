package com.example.bill_splitter_backend.groups;

import com.example.bill_splitter_backend.entity.User;
import jakarta.persistence.*;
import java.time.Instant;
import lombok.Getter;

@Entity
@Getter
@Table(name = "expense_groups")
public class ExpenseGroup {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id;
    @Column(nullable = false, length = 100) String name;
    @Column(nullable = false, length = 500) String description;
    @Column(nullable = false, length = 3) String currency = "INR";
    @ManyToOne(fetch = FetchType.LAZY, optional = false) @JoinColumn(name = "owner_id") User owner;
    @Column(nullable = false) boolean archived;
    @Column(name = "created_at", nullable = false) Instant createdAt;

    protected ExpenseGroup() {}
    ExpenseGroup(String name, String description, User owner) {
        this.name = name; this.description = description; this.owner = owner;
        this.createdAt = Instant.now();
    }
}
