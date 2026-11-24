package com.example.bill_splitter_backend.expenses;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Component;

@Component
public class EqualSplitCalculator {
    public Map<Long, BigDecimal> allocate(BigDecimal total, List<Long> participants) {
        if (participants.isEmpty() || participants.stream().distinct().count() != participants.size())
            throw new IllegalArgumentException("Choose distinct participants");
        long paise = total.setScale(2, RoundingMode.UNNECESSARY).movePointRight(2).longValueExact();
        if (paise <= 0) throw new IllegalArgumentException("Total must be positive");
        var ids = participants.stream().sorted().toList();
        var result = new LinkedHashMap<Long, BigDecimal>();
        for (int i = 0; i < ids.size(); i++)
            result.put(ids.get(i), BigDecimal.valueOf(paise / ids.size() + (i < paise % ids.size() ? 1 : 0), 2));
        if (result.values().stream().reduce(BigDecimal.ZERO, BigDecimal::add).compareTo(total) != 0)
            throw new IllegalStateException("Shares must equal total");
        return result;
    }
}
