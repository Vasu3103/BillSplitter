package com.example.bill_splitter_backend.expenses;

import java.math.BigDecimal;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

@Service @Transactional(readOnly = true)
public class ExpenseLedger {
    private final ExpenseRepository expenses;
    private final SplitRepository splits;
    private final com.example.bill_splitter_backend.settlements.SettlementLedger repayments;
    public ExpenseLedger(ExpenseRepository expenses, SplitRepository splits, com.example.bill_splitter_backend.settlements.SettlementLedger repayments) { this.expenses = expenses; this.splits = splits; this.repayments=repayments; }
    public void requireZeroBalance(Long groupId, Long userId) {
        var paid = expenses.paid(groupId, userId);
        var owed = splits.allocated(groupId, userId);
        repayments.requireNoPending(groupId,userId);
        if ((paid == null ? BigDecimal.ZERO : paid).subtract(owed == null ? BigDecimal.ZERO : owed).add(repayments.adjustment(groupId,userId)).signum() != 0)
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This member has an outstanding balance and cannot leave or be removed");
    }
}
