package com.example.bill_splitter_backend.expenses;

import com.example.bill_splitter_backend.entity.User;
import com.example.bill_splitter_backend.groups.GroupAccess;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;
import org.springframework.data.domain.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;
import static com.example.bill_splitter_backend.expenses.ExpenseDtos.*;

@Service @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
public class ExpenseService {
    private final GroupAccess groups;
    private final ExpenseRepository expenses;
    private final SplitRepository splits;
    private final SplitCalculator calculator;
    private final RevisionRepository revisions;
    private final ObjectMapper json;
    public ExpenseService(GroupAccess groups,ExpenseRepository expenses,SplitRepository splits,SplitCalculator calculator,RevisionRepository revisions,ObjectMapper json) {
        this.groups=groups; this.expenses=expenses; this.splits=splits; this.calculator=calculator; this.revisions=revisions; this.json=json;
    }
    @Transactional(isolation=Isolation.READ_COMMITTED)
    public Creation create(Long groupId,ExpenseRequest r,User creator) {
        var group=groups.lockForMember(groupId,creator);
        var allocation=calculator.allocate(r);
        var existing=expenses.findByCreatorIdAndRequestId(creator.getId(),r.requestId());
        if(existing.isPresent()) {
            var e=existing.get();
            var original=e.initialRequest==null?fingerprint(requestFrom(e)):e.initialRequest;
            if(!e.group.getId().equals(groupId)||!original.equals(fingerprint(r))) throw error(HttpStatus.CONFLICT,"This request identifier was already used for another expense");
            return new Creation(detail(e,creator),false);
        }
        open(group.isArchived());
        if(!group.getCurrency().equals(r.currency())) throw error(HttpStatus.BAD_REQUEST,"Use the group's currency");
        var active=groups.activeUsers(groupId);
        var payer=active.stream().filter(u->u.getId().equals(r.payerId())).findFirst().orElseThrow(()->error(HttpStatus.BAD_REQUEST,"The payer must be an active group member"));
        if(!active.stream().map(User::getId).toList().containsAll(r.participantIds())) throw error(HttpStatus.BAD_REQUEST,"Every participant must be an active group member");
        var e=new Expense(group,payer,creator,r); e.initialRequest=fingerprint(r); expenses.saveAndFlush(e);
        saveShares(e,r,allocation,active); splits.flush();
        audit(e,creator,"CREATED","",null,null,e.createdAt);
        return new Creation(detail(e,creator),true);
    }
    @Transactional(isolation=Isolation.READ_COMMITTED)
    public ExpenseDetail edit(Long id,EditRequest edit,User user) {
        var e=forChange(id,user); var r=edit.expense();
        String payload="EDIT:"+edit.expectedVersion()+":"+edit.reason().strip()+":"+fingerprint(r);
        var replay=replay(e,r.requestId(),payload); if(replay!=null) return withPermission(replay,e,user);
        ready(e,edit.expectedVersion());
        if(!e.currency.equals(r.currency())) throw error(HttpStatus.BAD_REQUEST,"Use the group's currency");
        var allocation=calculator.allocate(r);
        var old=splits.forExpense(id); var active=groups.activeUsers(e.group.getId());
        var allowed=new HashMap<Long,User>(); active.forEach(u->allowed.put(u.getId(),u));
        old.forEach(s->allowed.put(s.user.getId(),s.user)); allowed.put(e.payer.getId(),e.payer);
        if(!allowed.containsKey(r.payerId())||!allowed.keySet().containsAll(r.participantIds())) throw error(HttpStatus.BAD_REQUEST,"Choose group members from this expense or the active membership");
        preserveDeparted(e,old,r.payerId(),r.total(),allocation,active);
        baseline(e);
        e.description=r.description().strip(); e.category=r.category(); e.total=r.total().setScale(2); e.expenseDate=r.expenseDate(); e.payer=allowed.get(r.payerId()); e.splitMethod=r.method(); e.changeKey=r.requestId();
        splits.deleteAll(old); splits.flush(); saveShares(e,r,allocation,new ArrayList<>(allowed.values())); splits.flush(); expenses.flush();
        audit(e,user,"EDITED",edit.reason().strip(),r.requestId(),payload,now());
        return detail(e,user);
    }
    @Transactional(isolation=Isolation.READ_COMMITTED)
    public ExpenseDetail voidExpense(Long id,VoidRequest r,User user) {
        var e=forChange(id,user); String payload="VOID:"+r.expectedVersion()+":"+r.reason().strip();
        var replay=replay(e,r.requestId(),payload); if(replay!=null) return withPermission(replay,e,user);
        ready(e,r.expectedVersion());
        preserveDeparted(e,splits.forExpense(id),null,BigDecimal.ZERO,Map.of(),groups.activeUsers(e.group.getId()));
        baseline(e); e.voided=true; expenses.flush();
        audit(e,user,"VOIDED",r.reason().strip(),r.requestId(),payload,now()); return detail(e,user);
    }
    private void preserveDeparted(Expense e,List<ExpenseSplit> old,Long payer,BigDecimal total,Map<Long,BigDecimal> allocation,List<User> active) {
        var activeIds=active.stream().map(User::getId).toList(); var ids=new HashSet<Long>(); old.forEach(s->ids.add(s.user.getId())); ids.add(e.payer.getId());
        for(Long id:ids) if(!activeIds.contains(id)) {
            BigDecimal before=e.payer.getId().equals(id)?e.total:BigDecimal.ZERO;
            before=before.subtract(old.stream().filter(s->s.user.getId().equals(id)).map(s->s.amount).reduce(BigDecimal.ZERO,BigDecimal::add));
            BigDecimal after=id.equals(payer)?total:BigDecimal.ZERO; after=after.subtract(allocation.getOrDefault(id,BigDecimal.ZERO));
            if(before.compareTo(after)!=0) throw error(HttpStatus.CONFLICT,"This change would alter a former member's balance. Keep their original contribution.");
        }
    }
    private Expense forChange(Long id,User user) {
        var groupId=expenses.groupId(id); if(groupId==null) throw error(HttpStatus.NOT_FOUND,"Expense not found");
        groups.lockForMember(groupId,user); var e=expenses.findById(id).orElseThrow();
        if(!editor(e,user)) throw error(HttpStatus.FORBIDDEN,"Only the expense creator or group owner can change this expense"); return e;
    }
    private void ready(Expense e,long expected) {
        open(e.group.isArchived());
        if(e.version!=expected) throw error(HttpStatus.CONFLICT,"This expense has changed. Reload it before making another change.");
        if(e.voided) throw error(HttpStatus.CONFLICT,"This expense is voided. Record a replacement expense instead.");
    }
    private ExpenseDetail replay(Expense e,UUID id,String payload) {
        var previous=revisions.findByExpenseIdAndRequestId(e.id,id);
        if(previous.isEmpty()) return null;
        if(!payload.equals(previous.get().requestPayload)) throw error(HttpStatus.CONFLICT,"This request identifier was already used for another change");
        return json.readValue(previous.get().snapshot,ExpenseDetail.class);
    }
    private void baseline(Expense e) {
        var original=e.initialRequest==null?fingerprint(requestFrom(e)):e.initialRequest;
        if(!revisions.existsByExpenseIdAndVersion(e.id,0)) audit(e,e.creator,"CREATED","",null,null,e.createdAt);
        e.initialRequest=original;
    }
    private void audit(Expense e,User actor,String action,String reason,UUID key,String payload,Instant time) {
        var v=new ExpenseRevision(); v.expense=e; v.version=e.version; v.actor=actor; v.action=action; v.reason=reason; v.requestId=key; v.requestPayload=payload; v.occurredAt=time;
        v.snapshot=json.writeValueAsString(new ExpenseDetail(summary(e),shares(e),false));
        v.description=e.description; v.category=e.category.name(); v.amount=e.total; v.currency=e.currency; v.payerId=e.payer.getId(); revisions.save(v);
    }
    private void saveShares(Expense e,ExpenseRequest r,Map<Long,BigDecimal> allocation,List<User> users) {
        allocation.forEach((id,amount)-> { var s=new ExpenseSplit(e,users.stream().filter(u->u.getId().equals(id)).findFirst().orElseThrow(),amount);
            s.splitValue=r.splitValues()==null?null:r.splitValues().stream().filter(v->v.userId().equals(id)).map(SplitInput::value).findFirst().orElse(null); splits.save(s); });
    }
    private ExpenseRequest requestFrom(Expense e) {
        var rows=splits.forExpense(e.id);
        return new ExpenseRequest(e.requestId,e.description,e.category,e.total,e.currency,e.expenseDate,e.payer.getId(),rows.stream().map(s->s.user.getId()).toList(),e.splitMethod,
            e.splitMethod==SplitMethod.EQUAL?null:rows.stream().map(s->new SplitInput(s.user.getId(),s.splitValue)).toList());
    }
    private String fingerprint(ExpenseRequest r) {
        var values=r.splitValues()==null?List.of():r.splitValues().stream().sorted(Comparator.comparing(SplitInput::userId)).map(v->List.of(v.userId(),v.value().stripTrailingZeros().toPlainString())).toList();
        return json.writeValueAsString(List.of(r.description().strip(),r.category(),r.total().setScale(2).toPlainString(),r.currency(),r.expenseDate(),r.payerId(),r.participantIds().stream().sorted().toList(),r.method(),values));
    }
    public ExpensePage list(Long groupId,int page,int size,User user) {
        groups.requireMember(groupId,user); bounds(page,size);
        var result=expenses.findByGroupId(groupId,PageRequest.of(page,size,Sort.by(Sort.Order.desc("expenseDate"),Sort.Order.desc("id"))));
        return new ExpensePage(result.getContent().stream().map(ExpenseService::summary).toList(),page,size,result.getTotalElements(),result.getTotalPages());
    }
    public ExpenseDetail detail(Long id,User user) { var e=read(id,user); return detail(e,user); }
    public RevisionPage history(Long id,int page,int size,User user) {
        var e=read(id,user); bounds(page,size);
        var rows=revisions.findByExpenseId(id,PageRequest.of(page,size,Sort.by(Sort.Direction.DESC,"version")));
        if(rows.getTotalElements()==0&&e.version==0) return new RevisionPage(page==0?List.of(new Revision(0,"CREATED",e.creator.getId(),e.creator.getName(),"",e.createdAt,new ExpenseDetail(summary(e),shares(e),false))):List.of(),page,size,1,1);
        return new RevisionPage(rows.stream().map(v->new Revision(v.version,v.action,v.actor.getId(),v.actor.getName(),v.reason,v.occurredAt,json.readValue(v.snapshot,ExpenseDetail.class))).toList(),page,size,rows.getTotalElements(),rows.getTotalPages());
    }
    private Expense read(Long id,User user) { var e=expenses.findById(id).orElseThrow(()->error(HttpStatus.NOT_FOUND,"Expense not found")); groups.requireMember(e.group.getId(),user); return e; }
    private List<Share> shares(Expense e) { return splits.forExpense(e.id).stream().map(s->new Share(s.user.getId(),s.user.getName(),s.amount.toPlainString(),s.splitValue==null?null:s.splitValue.stripTrailingZeros().toPlainString())).toList(); }
    private ExpenseDetail detail(Expense e,User user) { return new ExpenseDetail(summary(e),shares(e),!e.voided&&!e.group.isArchived()&&editor(e,user)); }
    private ExpenseDetail withPermission(ExpenseDetail snapshot,Expense e,User user) { return new ExpenseDetail(snapshot.expense(),snapshot.shares(),!e.voided&&!e.group.isArchived()&&editor(e,user)); }
    private boolean editor(Expense e,User user) { return e.creator.getId().equals(user.getId())||e.group.getOwner().getId().equals(user.getId()); }
    static ExpenseSummary summary(Expense e) { return new ExpenseSummary(e.id,e.group.getId(),e.group.getName(),e.description,e.category,e.total.toPlainString(),e.currency,e.expenseDate,e.payer.getId(),e.payer.getName(),e.creator.getId(),e.creator.getName(),e.createdAt,e.version,e.voided,e.splitMethod); }
    private void open(boolean archived) { if(archived) throw error(HttpStatus.CONFLICT,"This group is archived and cannot be changed"); }
    private void bounds(int page,int size) { if(page<0||size<1||size>100||(long)page*size>Integer.MAX_VALUE) throw error(HttpStatus.BAD_REQUEST,"Use a nonnegative page and a size between 1 and 100"); }
    private Instant now() { return Instant.now().truncatedTo(java.time.temporal.ChronoUnit.MICROS); }
    private ResponseStatusException error(HttpStatus status,String message) { return new ResponseStatusException(status,message); }
}
