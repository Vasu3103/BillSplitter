package com.example.bill_splitter_backend.expenses;

import com.example.bill_splitter_backend.entity.User;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import static com.example.bill_splitter_backend.expenses.ExpenseDtos.*;

@RestController @RequestMapping("/api")
public class ExpenseController {
    private final ExpenseService service;
    public ExpenseController(ExpenseService service) { this.service = service; }
    @PostMapping("/groups/{id}/expenses")
    public ResponseEntity<ExpenseDetail> create(@PathVariable Long id, @Valid @RequestBody ExpenseRequest request, @AuthenticationPrincipal User user) {
        var result = service.create(id, request, user);
        return ResponseEntity.status(result.created() ? 201 : 200).body(result.detail());
    }
    @GetMapping("/groups/{id}/expenses")
    public ExpensePage list(@PathVariable Long id, @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size, @AuthenticationPrincipal User user) { return service.list(id, page, size, user); }
    @GetMapping("/expenses/{id}")
    public ExpenseDetail detail(@PathVariable Long id, @AuthenticationPrincipal User user) { return service.detail(id, user); }
    @PutMapping("/expenses/{id}")
    public ExpenseDetail edit(@PathVariable Long id,@Valid @RequestBody EditRequest request,@AuthenticationPrincipal User user) { return service.edit(id,request,user); }
    @PostMapping("/expenses/{id}/void")
    public ExpenseDetail voidExpense(@PathVariable Long id,@Valid @RequestBody VoidRequest request,@AuthenticationPrincipal User user) { return service.voidExpense(id,request,user); }
    @GetMapping("/expenses/{id}/revisions")
    public RevisionPage history(@PathVariable Long id,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="10") int size,@AuthenticationPrincipal User user) { return service.history(id,page,size,user); }
}
