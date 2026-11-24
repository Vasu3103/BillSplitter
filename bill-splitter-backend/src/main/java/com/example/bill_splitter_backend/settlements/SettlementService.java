package com.example.bill_splitter_backend.settlements;

import com.example.bill_splitter_backend.entity.User;
import com.example.bill_splitter_backend.groups.GroupAccess;
import com.example.bill_splitter_backend.expenses.BalanceService;
import java.math.BigDecimal;
import java.util.*;
import org.springframework.data.domain.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import static com.example.bill_splitter_backend.settlements.SettlementDtos.*;

@Service @Transactional(readOnly=true, isolation=Isolation.REPEATABLE_READ)
public class SettlementService {
    private final GroupAccess groups;
    private final SettlementRepository repository;
    private final BalanceService balances;
    public SettlementService(GroupAccess groups, SettlementRepository repository, BalanceService balances) { this.groups=groups; this.repository=repository; this.balances=balances; }
    @Transactional(isolation=Isolation.READ_COMMITTED)
    public Creation create(Long groupId, Request r, User user) {
        var group=groups.lockForMember(groupId,user);
        var existing=repository.findBySenderIdAndRequestId(user.getId(),r.requestId());
        if (existing.isPresent()) {
            var s=existing.get();
            if (!s.getGroup().getId().equals(groupId) || !s.getRecipient().getId().equals(r.recipientId()) || s.getAmount().compareTo(r.amount())!=0
                || !s.getCurrency().equals(r.currency()) || !s.getSettlementDate().equals(r.settlementDate())) throw error(HttpStatus.CONFLICT,"This request identifier was already used for another repayment");
            return new Creation(response(s),false);
        }
        if (group.isArchived()) throw error(HttpStatus.CONFLICT,"This group is archived and cannot accept new repayments");
        if (r.recipientId().equals(user.getId())) throw error(HttpStatus.BAD_REQUEST,"Choose another member as the recipient");
        var recipient=groups.activeUsers(groupId).stream().filter(u->u.getId().equals(r.recipientId())).findFirst()
            .orElseThrow(()->error(HttpStatus.BAD_REQUEST,"The recipient must be an active group member"));
        return new Creation(response(repository.save(new Settlement(group,user,recipient,r))),true);
    }
    @Transactional(isolation=Isolation.READ_COMMITTED)
    public SettlementResponse respond(Long id, User user, boolean confirm) {
        var groupId=repository.groupId(id).orElseThrow(()->error(HttpStatus.NOT_FOUND,"Repayment not found"));
        groups.lockForMember(groupId,user);
        var s=repository.findById(id).orElseThrow();
        if (!s.getRecipient().getId().equals(user.getId())) throw error(HttpStatus.FORBIDDEN,"Only the recipient can confirm or reject this repayment");
        var desired=confirm?Status.CONFIRMED:Status.REJECTED;
        if (s.getStatus()==desired) return response(s);
        if (s.getStatus()!=Status.PENDING) throw error(HttpStatus.CONFLICT,"This repayment has already been answered");
        s.respond(desired); return response(s);
    }
    public SettlementResponse detail(Long id, User user) {
        var s=repository.findById(id).orElseThrow(()->error(HttpStatus.NOT_FOUND,"Repayment not found"));
        groups.requireMember(s.getGroup().getId(),user); return response(s);
    }
    public SettlementPage list(Long id,int page,int size,User user) {
        groups.requireMember(id,user); bounds(page,size);
        var result=repository.findByGroupId(id,PageRequest.of(page,size,Sort.by(Sort.Order.desc("createdAt"),Sort.Order.desc("id"))));
        return new SettlementPage(result.getContent().stream().map(SettlementService::response).toList(),page,size,result.getTotalElements(),result.getTotalPages());
    }
    public RepaymentExplanation explanation(Long id,Long userId,int page,int size,User user) {
        groups.requireMember(id,user); bounds(page,size);
        if (groups.ledgerMembers(id).stream().noneMatch(m->m.userId().equals(userId))) throw error(HttpStatus.NOT_FOUND,"Group member not found");
        var result=repository.confirmedEntries(id,userId,PageRequest.of(page,size));
        return new RepaymentExplanation(result.getContent().stream().map(s->new RepaymentEntry(response(s),
            (s.getSender().getId().equals(userId)?s.getAmount():s.getAmount().negate()).toPlainString())).toList(),page,size,result.getTotalElements(),result.getTotalPages());
    }
    public Suggestions suggestions(Long id,User user) {
        var group=balances.group(id,user);
        var debtors=new ArrayList<Position>(); var creditors=new ArrayList<Position>();
        for (var m:group.members()) {
            var amount=new BigDecimal(m.balance());
            if (amount.signum()<0) debtors.add(new Position(m.userId(),m.name(),amount.negate()));
            else if (amount.signum()>0) creditors.add(new Position(m.userId(),m.name(),amount));
        }
        var order=Comparator.comparing((Position p)->p.amount).reversed().thenComparing(p->p.id);
        debtors.sort(order); creditors.sort(order);
        var transfers=new ArrayList<Transfer>(); int i=0,j=0;
        while(i<debtors.size() && j<creditors.size()) {
            var d=debtors.get(i); var c=creditors.get(j); var amount=d.amount.min(c.amount);
            transfers.add(new Transfer(d.id,d.name,c.id,c.name,amount.setScale(2).toPlainString()));
            d.amount=d.amount.subtract(amount); c.amount=c.amount.subtract(amount);
            if(d.amount.signum()==0)i++; if(c.amount.signum()==0)j++;
        }
        var pending=repository.pendingAmount(id);
        return new Suggestions(id,group.currency(),transfers,(pending==null?BigDecimal.ZERO:pending).setScale(2).toPlainString(),repository.countByGroupIdAndStatus(id,Status.PENDING));
    }
    private static class Position { final Long id; final String name; BigDecimal amount; Position(Long id,String name,BigDecimal amount){this.id=id;this.name=name;this.amount=amount;} }
    static SettlementResponse response(Settlement s) { return new SettlementResponse(s.getId(),s.getGroup().getId(),s.getSender().getId(),s.getSender().getName(),s.getRecipient().getId(),s.getRecipient().getName(),s.getAmount().toPlainString(),s.getCurrency(),s.getSettlementDate(),s.getStatus(),s.getCreatedAt(),s.getRespondedAt()); }
    private void bounds(int page,int size) { if(page<0||size<1||size>100||(long)page*size>Integer.MAX_VALUE)throw error(HttpStatus.BAD_REQUEST,"Use a nonnegative page and a size between 1 and 100"); }
    private ResponseStatusException error(HttpStatus status,String message){return new ResponseStatusException(status,message);}
}
