package com.example.bill_splitter_backend.settlements;

import java.math.BigDecimal;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

@Service @Transactional(readOnly=true)
public class SettlementLedger {
    private final SettlementRepository repository;
    public SettlementLedger(SettlementRepository repository) { this.repository=repository; }
    public Map<Long,BigDecimal> groupSent(Long id) { return map(repository.sentByMember(id)); }
    public Map<Long,BigDecimal> groupReceived(Long id) { return map(repository.receivedByMember(id)); }
    public Map<Long,BigDecimal> accountSent(Long id) { return map(repository.accountSent(id)); }
    public Map<Long,BigDecimal> accountReceived(Long id) { return map(repository.accountReceived(id)); }
    public BigDecimal adjustment(Long groupId, Long userId) { return zero(repository.sent(groupId,userId)).subtract(zero(repository.received(groupId,userId))); }
    public void requireNoPending(Long groupId, Long userId) {
        if (repository.pendingForMember(groupId,userId)>0) throw new ResponseStatusException(HttpStatus.CONFLICT,"Answer pending repayments before this member leaves or is removed");
    }
    private Map<Long,BigDecimal> map(List<SettlementRepository.Amount> values) { return values.stream().collect(Collectors.toMap(SettlementRepository.Amount::getId,SettlementRepository.Amount::getAmount)); }
    private BigDecimal zero(BigDecimal n) { return n==null?BigDecimal.ZERO:n; }
}
