package com.example.bill_splitter_backend.expenses;

import java.math.*;
import java.util.*;
import org.springframework.stereotype.Component;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import static com.example.bill_splitter_backend.expenses.ExpenseDtos.*;

@Component
public class SplitCalculator {
    private final EqualSplitCalculator equal;
    public SplitCalculator(EqualSplitCalculator equal) { this.equal=equal; }
    public Map<Long,BigDecimal> allocate(ExpenseRequest r) {
        var ids=r.participantIds().stream().sorted().toList();
        if(ids.stream().distinct().count()!=ids.size()) throw bad("Choose distinct participants");
        if(r.method()==SplitMethod.EQUAL) {
            if(r.splitValues()!=null&&!r.splitValues().isEmpty()) throw bad("Equal splits do not take values");
            return equal.allocate(r.total(),ids);
        }
        if(r.splitValues()==null||r.splitValues().size()!=ids.size()) throw bad("Enter one split value for every participant");
        var values=new TreeMap<Long,BigDecimal>();
        for(var s:r.splitValues()) if(values.put(s.userId(),s.value())!=null) throw bad("Choose distinct split members");
        if(!new ArrayList<>(values.keySet()).equals(ids)) throw bad("Split values must match the participants");
        var sum=values.values().stream().reduce(BigDecimal.ZERO,BigDecimal::add);
        if(r.method()==SplitMethod.EXACT) {
            if(values.values().stream().anyMatch(v->v.stripTrailingZeros().scale()>2)) throw bad("Exact amounts allow two decimal places");
            if(sum.compareTo(r.total())!=0) throw bad("Exact amounts must add up to the total");
            values.replaceAll((id,v)->v.setScale(2)); return values;
        }
        if(r.method()==SplitMethod.PERCENTAGE&&sum.compareTo(new BigDecimal("100"))!=0) throw bad("Percentages must add up to 100");
        if(r.method()==SplitMethod.WEIGHTED&&values.values().stream().anyMatch(v->v.signum()<=0)) throw bad("Weights must be positive");
        // Hamilton allocation: floor exact rational shares, then largest remainder; ties by user ID.
        long paise=r.total().movePointRight(2).longValueExact();
        var shares=new TreeMap<Long,BigDecimal>(); var remainder=new HashMap<Long,BigDecimal>(); long used=0;
        for(var entry:values.entrySet()) {
            var numerator=entry.getValue().multiply(BigDecimal.valueOf(paise));
            long base=numerator.divide(sum,0,RoundingMode.DOWN).longValueExact(); used+=base;
            shares.put(entry.getKey(),BigDecimal.valueOf(base,2));
            remainder.put(entry.getKey(),numerator.subtract(sum.multiply(BigDecimal.valueOf(base))));
        }
        var order=ids.stream().sorted(Comparator.<Long,BigDecimal>comparing(remainder::get).reversed().thenComparingLong(Long::longValue)).toList();
        for(int i=0;i<paise-used;i++) shares.compute(order.get(i),(id,v)->v.add(new BigDecimal("0.01")));
        return shares;
    }
    private ResponseStatusException bad(String message) { return new ResponseStatusException(HttpStatus.BAD_REQUEST,message); }
}
