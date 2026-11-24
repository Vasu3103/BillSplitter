package com.example.bill_splitter_backend.settlements;
import com.example.bill_splitter_backend.entity.User;
import com.example.bill_splitter_backend.groups.GroupAccess;
import com.example.bill_splitter_backend.expenses.ExpenseDtos.Category;
import java.time.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController @RequestMapping("/api") @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
public class ActivityController {
    private final GroupAccess groups; private final JdbcTemplate sql;
    public ActivityController(GroupAccess groups,JdbcTemplate sql){this.groups=groups;this.sql=sql;}
    public record Event(String type,Long expenseId,Long settlementId,String description,String actorName,String otherName,String amount,String currency,Instant occurredAt) {}
    public record ActivityPage(List<Event> items,int page,int size,long totalItems,int totalPages) {}
    private static final Set<String> TYPES=Set.of("EXPENSE_CREATED","EXPENSE_EDITED","EXPENSE_VOIDED","SETTLEMENT_RECORDED","SETTLEMENT_CONFIRMED","SETTLEMENT_REJECTED");
    private static final String EVENTS="""
        SELECT 'EXPENSE_CREATED' AS kind,e.id AS expense_id,CAST(NULL AS BIGINT) AS settlement_id,
          coalesce(v.description,e.description) AS description,u.name AS actor_name,p.name AS other_name,
          coalesce(v.amount,e.total) AS amount,e.currency,e.created_at AS occurred_at,
          e.creator_id AS actor_id,coalesce(v.payer_id,e.payer_id) AS other_id,coalesce(v.category,e.category) AS category
        FROM expenses e LEFT JOIN expense_revisions v ON v.expense_id=e.id AND v.version=0
          JOIN users u ON u.id=e.creator_id JOIN users p ON p.id=coalesce(v.payer_id,e.payer_id) WHERE e.group_id=?
        UNION ALL
        SELECT CASE WHEN v.action='EDITED' THEN 'EXPENSE_EDITED' ELSE 'EXPENSE_VOIDED' END,e.id,CAST(NULL AS BIGINT),v.description,
          u.name,p.name,v.amount,v.currency,v.occurred_at,v.actor_id,v.payer_id,v.category
        FROM expense_revisions v JOIN expenses e ON e.id=v.expense_id JOIN users u ON u.id=v.actor_id JOIN users p ON p.id=v.payer_id
          WHERE e.group_id=? AND v.action<>'CREATED'
        UNION ALL
        SELECT 'SETTLEMENT_RECORDED',CAST(NULL AS BIGINT),s.id,'Repayment',u.name,p.name,s.amount,s.currency,s.created_at,s.sender_id,s.recipient_id,CAST(NULL AS VARCHAR(30))
        FROM settlements s JOIN users u ON u.id=s.sender_id JOIN users p ON p.id=s.recipient_id WHERE s.group_id=?
        UNION ALL
        SELECT CASE WHEN s.status='CONFIRMED' THEN 'SETTLEMENT_CONFIRMED' ELSE 'SETTLEMENT_REJECTED' END,
          CAST(NULL AS BIGINT),s.id,'Repayment',p.name,u.name,s.amount,s.currency,s.responded_at,s.recipient_id,s.sender_id,CAST(NULL AS VARCHAR(30))
        FROM settlements s JOIN users u ON u.id=s.sender_id JOIN users p ON p.id=s.recipient_id WHERE s.group_id=? AND s.status<>'PENDING'
        """;
    @GetMapping("/groups/{id}/activity")
    public ActivityPage activity(@PathVariable Long id,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size,
        @RequestParam(required=false) Long memberId,@RequestParam(required=false) Category category,@RequestParam(required=false) LocalDate from,
        @RequestParam(required=false) LocalDate to,@RequestParam(required=false) String type,@AuthenticationPrincipal User user) {
        groups.requireMember(id,user);
        if(page<0||size<1||size>100||(long)page*size>Integer.MAX_VALUE) throw bad("Use a nonnegative page and a size between 1 and 100");
        if(type!=null&&!TYPES.contains(type)) throw bad("Choose a supported activity type");
        if(from!=null&&to!=null&&from.isAfter(to)) throw bad("The start date must not follow the end date");
        if(memberId!=null&&groups.ledgerMembers(id).stream().noneMatch(m->m.userId().equals(memberId))) throw bad("Choose a group member");
        var args=new ArrayList<Object>(List.of(id,id,id,id)); var where=new StringBuilder(" WHERE 1=1");
        if(memberId!=null){where.append(" AND (actor_id=? OR other_id=?)");args.add(memberId);args.add(memberId);}
        if(category!=null){where.append(" AND category=?");args.add(category.name());}
        if(type!=null){where.append(" AND kind=?");args.add(type);}
        if(from!=null){where.append(" AND occurred_at>=?");args.add(java.sql.Timestamp.from(from.atStartOfDay(ZoneOffset.UTC).toInstant()));}
        if(to!=null){where.append(" AND occurred_at<?");args.add(java.sql.Timestamp.from(to.plusDays(1).atStartOfDay(ZoneOffset.UTC).toInstant()));}
        var source=" FROM ("+EVENTS+") events"+where;
        long total=sql.queryForObject("SELECT count(*)"+source,Long.class,args.toArray());
        args.add(size);args.add((long)page*size);
        var items=sql.query("SELECT *"+source+" ORDER BY occurred_at DESC,kind DESC,coalesce(expense_id,settlement_id) DESC LIMIT ? OFFSET ?",
          (r,n)->new Event(r.getString("kind"),(Long)r.getObject("expense_id"),(Long)r.getObject("settlement_id"),r.getString("description"),r.getString("actor_name"),r.getString("other_name"),r.getBigDecimal("amount").setScale(2).toPlainString(),r.getString("currency"),r.getTimestamp("occurred_at").toInstant()),args.toArray());
        return new ActivityPage(items,page,size,total,(int)((total+size-1)/size));
    }
    private ResponseStatusException bad(String message){return new ResponseStatusException(HttpStatus.BAD_REQUEST,message);}
}
