package com.example.bill_splitter_backend.groups;

import com.example.bill_splitter_backend.entity.User;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import static com.example.bill_splitter_backend.groups.GroupDtos.*;

@RestController
@RequestMapping("/api")
public class GroupController {
    private final GroupService service;
    public GroupController(GroupService service) { this.service = service; }
    @PostMapping("/groups") @ResponseStatus(HttpStatus.CREATED)
    public GroupDetail create(@Valid @RequestBody GroupRequest request, @AuthenticationPrincipal User user) { return service.create(request, user); }
    @GetMapping("/groups")
    public List<GroupSummary> list(@AuthenticationPrincipal User user) { return service.list(user); }
    @GetMapping("/groups/{id}")
    public GroupDetail detail(@PathVariable Long id, @AuthenticationPrincipal User user) { return service.detail(id, user); }
    @PutMapping("/groups/{id}")
    public GroupDetail update(@PathVariable Long id, @Valid @RequestBody GroupRequest request, @AuthenticationPrincipal User user) { return service.update(id, request, user); }
    @PostMapping("/groups/{id}/archive")
    public GroupDetail archive(@PathVariable Long id, @AuthenticationPrincipal User user) { return service.archive(id, user); }
    @PostMapping("/groups/{id}/invitations") @ResponseStatus(HttpStatus.CREATED)
    public InvitationResponse invite(@PathVariable Long id, @Valid @RequestBody InviteRequest request, @AuthenticationPrincipal User user) { return service.invite(id, request, user); }
    @GetMapping("/invitations")
    public List<InvitationResponse> incoming(@AuthenticationPrincipal User user) { return service.incoming(user); }
    @PostMapping("/invitations/{id}/accept")
    public InvitationResponse accept(@PathVariable Long id, @AuthenticationPrincipal User user) { return service.respond(id, user, true); }
    @PostMapping("/invitations/{id}/decline")
    public InvitationResponse decline(@PathVariable Long id, @AuthenticationPrincipal User user) { return service.respond(id, user, false); }
    @PostMapping("/groups/{id}/leave") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void leave(@PathVariable Long id, @AuthenticationPrincipal User user) { service.leave(id, user); }
    @DeleteMapping("/groups/{id}/members/{userId}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remove(@PathVariable Long id, @PathVariable Long userId, @AuthenticationPrincipal User user) { service.remove(id, userId, user); }
    @PutMapping("/groups/{id}/owner")
    public GroupDetail transfer(@PathVariable Long id, @Valid @RequestBody OwnerRequest request, @AuthenticationPrincipal User user) { return service.transfer(id, request, user); }
}
