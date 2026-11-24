package com.example.bill_splitter_backend.expenses;

import jakarta.validation.constraints.*;
import jakarta.validation.Valid;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public final class ExpenseDtos {
    private ExpenseDtos() {}
    public enum Category { FOOD, GROCERIES, TRAVEL, RENT, UTILITIES, ENTERTAINMENT, OTHER }
    public enum SplitMethod { EQUAL, EXACT, PERCENTAGE, WEIGHTED }
    public record SplitInput(@NotNull @Positive Long userId, @NotNull @DecimalMin("0") @DecimalMax("9999999999.99") @Digits(integer=10,fraction=6) BigDecimal value) {}
    public record ExpenseRequest(
        @NotNull UUID requestId,
        @NotBlank @Size(max = 200) String description,
        @NotNull Category category,
        @NotNull @DecimalMin("0.01") @DecimalMax("9999999999.99") @Digits(integer = 10, fraction = 2) BigDecimal total,
        @NotBlank @Pattern(regexp = "INR") String currency,
        @NotNull LocalDate expenseDate,
        @NotNull @Positive Long payerId,
        @NotEmpty @Size(max = 100) List<@NotNull @Positive Long> participantIds,
        SplitMethod splitMethod, @Size(max=100) List<@NotNull @Valid SplitInput> splitValues) {
        public SplitMethod method() { return splitMethod == null ? SplitMethod.EQUAL : splitMethod; }
    }
    public record EditRequest(@NotNull @Valid ExpenseRequest expense, @NotNull @PositiveOrZero Long expectedVersion,
        @NotBlank @Size(max=500) String reason) {}
    public record VoidRequest(@NotNull UUID requestId, @NotNull @PositiveOrZero Long expectedVersion, @NotBlank @Size(max=500) String reason) {}
    public record ExpenseSummary(Long id, Long groupId, String groupName, String description, Category category,
        String total, String currency, LocalDate expenseDate, Long payerId, String payerName,
        Long creatorId, String creatorName, Instant createdAt, long version, boolean voided, SplitMethod splitMethod) {}
    public record Share(Long userId, String name, String amount, String value) {}
    public record ExpenseDetail(ExpenseSummary expense, List<Share> shares, boolean canEdit) {}
    public record Revision(long version, String action, Long actorId, String actorName, String reason, Instant occurredAt, ExpenseDetail snapshot) {}
    public record RevisionPage(List<Revision> items, int page, int size, long totalItems, int totalPages) {}
    public record ExpensePage(List<ExpenseSummary> items, int page, int size, long totalItems, int totalPages) {}
    public record Creation(ExpenseDetail detail, boolean created) {}
}
