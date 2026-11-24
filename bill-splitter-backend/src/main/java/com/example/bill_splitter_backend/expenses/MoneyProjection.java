package com.example.bill_splitter_backend.expenses;
import java.math.BigDecimal;
interface MoneyProjection {
    Long getId();
    BigDecimal getAmount();
}
