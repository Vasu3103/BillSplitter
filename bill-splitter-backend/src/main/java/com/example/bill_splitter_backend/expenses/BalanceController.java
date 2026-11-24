package com.example.bill_splitter_backend.expenses;

import com.example.bill_splitter_backend.entity.User;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import static com.example.bill_splitter_backend.expenses.BalanceDtos.*;

@RestController @RequestMapping("/api")
public class BalanceController {
    private final BalanceService service;
    public BalanceController(BalanceService service) { this.service = service; }
    @GetMapping("/groups/{id}/balances")
    public GroupBalances group(@PathVariable Long id, @AuthenticationPrincipal User user) { return service.group(id, user); }
    @GetMapping("/groups/{id}/balances/{userId}/entries")
    public Explanation explain(@PathVariable Long id, @PathVariable Long userId, @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size, @AuthenticationPrincipal User user) { return service.explain(id, userId, page, size, user); }
    @GetMapping("/dashboard/summary")
    public DashboardSummary dashboard(@AuthenticationPrincipal User user) { return service.dashboard(user); }
}
