package com.example.bill_splitter_backend.expenses;

import java.util.List;

public final class BalanceDtos {
    private BalanceDtos() {}
    public record MemberBalance(Long userId, String name, String status, String paid, String allocated, String balance, String repaymentSent, String repaymentReceived) {}
    public record GroupBalances(Long groupId, String groupName, String currency, boolean archived, List<MemberBalance> members, String totalBalance) {}
    public record Contribution(ExpenseDtos.ExpenseSummary expense, String paid, String allocated, String change) {}
    public record Explanation(Long groupId, String groupName, String currency, MemberBalance member,
        List<Contribution> items, int page, int size, long totalItems, int totalPages) {}
    public record AccountGroup(Long groupId, String groupName, String currency, boolean archived, String paid, String allocated, String balance, String repaymentSent, String repaymentReceived) {}
    public record CurrencySummary(String currency, String owed, String receivable, String net) {}
    public record DashboardSummary(List<CurrencySummary> currencies, List<AccountGroup> groups) {}
}
