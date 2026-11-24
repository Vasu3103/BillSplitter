package com.example.bill_splitter_backend.settlements;
import com.example.bill_splitter_backend.entity.User;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import static com.example.bill_splitter_backend.settlements.SettlementDtos.*;

@RestController @RequestMapping("/api")
public class SettlementController {
    private final SettlementService service;
    public SettlementController(SettlementService service){this.service=service;}
    @PostMapping("/groups/{id}/settlements") public ResponseEntity<SettlementResponse> create(@PathVariable Long id,@Valid @RequestBody Request r,@AuthenticationPrincipal User user){var result=service.create(id,r,user);return ResponseEntity.status(result.created()?201:200).body(result.settlement());}
    @GetMapping("/groups/{id}/settlements") public SettlementPage list(@PathVariable Long id,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size,@AuthenticationPrincipal User user){return service.list(id,page,size,user);}
    @GetMapping("/settlements/{id}") public SettlementResponse detail(@PathVariable Long id,@AuthenticationPrincipal User user){return service.detail(id,user);}
    @PostMapping("/settlements/{id}/confirm") public SettlementResponse confirm(@PathVariable Long id,@AuthenticationPrincipal User user){return service.respond(id,user,true);}
    @PostMapping("/settlements/{id}/reject") public SettlementResponse reject(@PathVariable Long id,@AuthenticationPrincipal User user){return service.respond(id,user,false);}
    @GetMapping("/groups/{id}/settlement-suggestions") public Suggestions suggestions(@PathVariable Long id,@AuthenticationPrincipal User user){return service.suggestions(id,user);}
    @GetMapping("/groups/{id}/balances/{userId}/repayments") public RepaymentExplanation explanation(@PathVariable Long id,@PathVariable Long userId,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size,@AuthenticationPrincipal User user){return service.explanation(id,userId,page,size,user);}
}
