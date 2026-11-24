package com.example.bill_splitter_backend.settlements;

import com.example.bill_splitter_backend.entity.User;
import com.example.bill_splitter_backend.groups.ExpenseGroup;
import jakarta.persistence.*;
import lombok.Getter;
import java.math.BigDecimal;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import static com.example.bill_splitter_backend.settlements.SettlementDtos.*;

@Entity @Table(name="settlements") @Getter
public class Settlement {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) Long id;
    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="group_id", nullable=false) ExpenseGroup group;
    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="sender_id", nullable=false) User sender;
    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="recipient_id", nullable=false) User recipient;
    @Column(nullable=false) UUID requestId;
    @Column(nullable=false, precision=12, scale=2) BigDecimal amount;
    @Column(nullable=false, length=3) String currency;
    @Column(nullable=false) LocalDate settlementDate;
    @Enumerated(EnumType.STRING) @Column(nullable=false, length=20) Status status = Status.PENDING;
    @Column(nullable=false) Instant createdAt;
    Instant respondedAt;
    protected Settlement() {}
    Settlement(ExpenseGroup group, User sender, User recipient, Request r) {
        this.group=group; this.sender=sender; this.recipient=recipient; requestId=r.requestId();
        amount=r.amount().setScale(2); currency=group.getCurrency(); settlementDate=r.settlementDate();
        createdAt=Instant.now().truncatedTo(ChronoUnit.MICROS);
    }
    void respond(Status status) { this.status=status; respondedAt=Instant.now().truncatedTo(ChronoUnit.MICROS); }
}
