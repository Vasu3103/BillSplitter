package com.example.bill_splitter_backend.expenses;

import com.example.bill_splitter_backend.entity.User;
import com.example.bill_splitter_backend.groups.GroupAccess;
import java.math.BigDecimal;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import static com.example.bill_splitter_backend.expenses.BalanceDtos.*;

/** One consistent snapshot; independently aggregate payments and shares to avoid multiplying totals. */
@Service @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class BalanceService {
    private final GroupAccess groups;
    private final ExpenseRepository expenses;
    private final SplitRepository splits;
    private final com.example.bill_splitter_backend.settlements.SettlementLedger repayments;
    public BalanceService(GroupAccess groups, ExpenseRepository expenses, SplitRepository splits, com.example.bill_splitter_backend.settlements.SettlementLedger repayments) {
        this.groups = groups; this.expenses = expenses; this.splits = splits;
        this.repayments = repayments;
    }
    public GroupBalances group(Long groupId, User user) {
        var group = groups.requireMember(groupId, user);
        var paid = amounts(expenses.paidByMember(groupId)); var allocated = amounts(splits.allocatedByMember(groupId));
        var sent=repayments.groupSent(groupId); var received=repayments.groupReceived(groupId);
        var members = groups.ledgerMembers(groupId).stream().map(m -> member(m, paid.get(m.userId()), allocated.get(m.userId()), sent.get(m.userId()), received.get(m.userId()))).toList();
        BigDecimal sum = members.stream().map(m -> new BigDecimal(m.balance())).reduce(BigDecimal.ZERO, BigDecimal::add);
        if (sum.signum() != 0) throw new IllegalStateException("Group balances must sum to zero");
        return new GroupBalances(group.getId(), group.getName(), group.getCurrency(), group.isArchived(), members, money(sum));
    }
    public Explanation explain(Long groupId, Long userId, int page, int size, User user) {
        var balances = group(groupId, user);
        var member = balances.members().stream().filter(m -> m.userId().equals(userId)).findFirst()
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Group member not found"));
        if (page < 0 || size < 1 || size > 100 || (long) page * size > Integer.MAX_VALUE)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Use a nonnegative page and a size between 1 and 100");
        var entries = expenses.contributions(groupId, userId, PageRequest.of(page, size));
        var items = entries.getContent().stream().map(entry -> {
            var e = entry.getExpense();
            BigDecimal paid = e.getPayer().getId().equals(userId) ? e.getTotal() : BigDecimal.ZERO;
            return new Contribution(ExpenseService.summary(e), money(paid), money(entry.getShare()), money(paid.subtract(entry.getShare())));
        }).toList();
        return new Explanation(groupId, balances.groupName(), balances.currency(), member, items, page, size, entries.getTotalElements(), entries.getTotalPages());
    }
    public DashboardSummary dashboard(User user) {
        var paid = amounts(expenses.accountPayments(user.getId())); var allocated = amounts(splits.accountShares(user.getId()));
        var sent=repayments.accountSent(user.getId()); var received=repayments.accountReceived(user.getId());
        var accountGroups = groups.activeGroups(user).stream().map(g -> {
            var payment = zero(paid.get(g.getId())); var share = zero(allocated.get(g.getId()));
            var sentAmount=zero(sent.get(g.getId())); var receivedAmount=zero(received.get(g.getId()));
            return new AccountGroup(g.getId(), g.getName(), g.getCurrency(), g.isArchived(), money(payment), money(share), money(payment.subtract(share).add(sentAmount).subtract(receivedAmount)), money(sentAmount), money(receivedAmount));
        }).toList();
        var currencyGroups = accountGroups.stream().collect(Collectors.groupingBy(AccountGroup::currency, TreeMap::new, Collectors.toList()));
        var currencies = currencyGroups.entrySet().stream().map(entry -> {
            BigDecimal owed = BigDecimal.ZERO, receivable = BigDecimal.ZERO;
            for (var group : entry.getValue()) {
                var balance = new BigDecimal(group.balance());
                if (balance.signum() < 0) owed = owed.add(balance.negate()); else receivable = receivable.add(balance);
            }
            return new CurrencySummary(entry.getKey(), money(owed), money(receivable), money(receivable.subtract(owed)));
        }).toList();
        return new DashboardSummary(currencies, accountGroups);
    }
    private MemberBalance member(GroupAccess.LedgerMember m, BigDecimal paid, BigDecimal allocated, BigDecimal sent, BigDecimal received) {
        return new MemberBalance(m.userId(), m.name(), m.status(), money(zero(paid)), money(zero(allocated)), money(zero(paid).subtract(zero(allocated)).add(zero(sent)).subtract(zero(received))), money(zero(sent)), money(zero(received)));
    }
    private Map<Long, BigDecimal> amounts(List<MoneyProjection> values) {
        return values.stream().collect(Collectors.toMap(MoneyProjection::getId, MoneyProjection::getAmount));
    }
    private BigDecimal zero(BigDecimal value) { return value == null ? BigDecimal.ZERO : value; }
    private String money(BigDecimal value) { return value.setScale(2).toPlainString(); }
}
