package com.example.bill_splitter_backend.settlements;

import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;

public final class SettlementDtos {
    private SettlementDtos() {}
    public enum Status { PENDING, CONFIRMED, REJECTED }
    public record Request(@NotNull UUID requestId, @NotNull @Positive Long recipientId,
        @NotNull @DecimalMin("0.01") @DecimalMax("9999999999.99") @Digits(integer=10, fraction=2) BigDecimal amount,
        @NotBlank @Pattern(regexp="INR") String currency, @NotNull LocalDate settlementDate) {}
    public record SettlementResponse(Long id, Long groupId, Long senderId, String senderName, Long recipientId,
        String recipientName, String amount, String currency, LocalDate settlementDate, Status status, Instant createdAt, Instant respondedAt) {}
    public record Creation(SettlementResponse settlement, boolean created) {}
    public record SettlementPage(List<SettlementResponse> items, int page, int size, long totalItems, int totalPages) {}
    public record Transfer(Long senderId, String senderName, Long recipientId, String recipientName, String amount) {}
    public record Suggestions(Long groupId, String currency, List<Transfer> transfers, String pendingAmount, long pendingCount) {}
    public record RepaymentEntry(SettlementResponse settlement, String change) {}
    public record RepaymentExplanation(List<RepaymentEntry> items, int page, int size, long totalItems, int totalPages) {}
}
