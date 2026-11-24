package com.example.bill_splitter_backend.groups;

import com.example.bill_splitter_backend.entity.User;
import com.example.bill_splitter_backend.repository.UserRepository;
import com.example.bill_splitter_backend.service.JwtService;
import com.jayway.jsonpath.JsonPath;
import java.net.URI;
import java.net.http.*;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.ActiveProfiles;
import static org.assertj.core.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = "spring.datasource.url=jdbc:h2:mem:groups_test;MODE=PostgreSQL;DB_CLOSE_DELAY=-1")
@ActiveProfiles("test")
class GroupsHttpTests {
    @LocalServerPort int port;
    @Autowired UserRepository users;
    @Autowired GroupRepository groups;
    @Autowired MemberRepository members;
    @Autowired InvitationRepository invitations;
    @Autowired JwtService jwt;
    final HttpClient http = HttpClient.newHttpClient();
    User owner, friend, outsider;
    String ownerToken, friendToken, outsiderToken;

    @BeforeEach void setup() {
        invitations.deleteAll(); members.deleteAll(); groups.deleteAll(); users.deleteAll();
        owner = users.save(new User("Owner", "owner@example.com", "unused-hash"));
        friend = users.save(new User("Friend", "friend@example.com", "unused-hash"));
        outsider = users.save(new User("Outsider", "outsider@example.com", "unused-hash"));
        ownerToken = jwt.generateToken(owner.getId()).token();
        friendToken = jwt.generateToken(friend.getId()).token();
        outsiderToken = jwt.generateToken(outsider.getId()).token();
    }
    HttpResponse<String> request(String method, String path, String body, String token) throws Exception {
        var builder = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api" + path))
            .header("Content-Type", "application/json");
        if (token != null) builder.header("Authorization", "Bearer " + token);
        return http.send(builder.method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(body)).build(), HttpResponse.BodyHandlers.ofString());
    }
    long number(HttpResponse<String> response, String path) { return ((Number) JsonPath.read(response.body(), path)).longValue(); }
    long create() throws Exception {
        var response = request("POST", "/groups", "{\"name\":\" Weekend Trip \",\"description\":\" Friends \",\"currency\":\"USD\"}", ownerToken);
        assertThat(response.statusCode()).isEqualTo(201);
        assertThat((String) JsonPath.read(response.body(), "$.group.name")).isEqualTo("Weekend Trip");
        assertThat((String) JsonPath.read(response.body(), "$.group.currency")).isEqualTo("INR");
        assertThat((String) JsonPath.read(response.body(), "$.group.role")).isEqualTo("OWNER");
        assertThat(number(response, "$.group.memberCount")).isEqualTo(1);
        assertThat(number(response, "$.members[0].userId")).isEqualTo(owner.getId());
        return number(response, "$.group.id");
    }
    long invite(long groupId, String email) throws Exception {
        var response = request("POST", "/groups/" + groupId + "/invitations", "{\"email\":\"" + email + "\"}", ownerToken);
        assertThat(response.statusCode()).isEqualTo(201);
        return number(response, "$.id");
    }
    void join(long id) throws Exception {
        long invitation = invite(id, "FRIEND@example.com");
        assertThat(request("POST", "/invitations/" + invitation + "/accept", "{}", friendToken).statusCode()).isEqualTo(200);
    }

    @Test void acceptedInvitationGrantsMembershipAndReloadKeepsIt() throws Exception {
        long id = create(); long invite = invite(id, "FRIEND@example.com");
        assertThat(request("GET", "/groups/" + id, null, friendToken).statusCode()).isEqualTo(404);
        assertThat(request("GET", "/groups", null, friendToken).body()).isEqualTo("[]");
        var incoming = request("GET", "/invitations", null, friendToken);
        assertThat(number(incoming, "$[0].id")).isEqualTo(invite);
        assertThat(request("GET", "/invitations", null, outsiderToken).body()).isEqualTo("[]");
        for (int retry = 0; retry < 2; retry++) assertThat(request("POST", "/invitations/" + invite + "/accept", "{}", friendToken).statusCode()).isEqualTo(200);
        var detail = request("GET", "/groups/" + id, null, friendToken);
        assertThat(detail.statusCode()).isEqualTo(200);
        assertThat(number(detail, "$.group.memberCount")).isEqualTo(2);
        assertThat((String) JsonPath.read(detail.body(), "$.group.role")).isEqualTo("MEMBER");
        assertThat((List<?>) JsonPath.read(detail.body(), "$.pendingInvitations")).isEmpty();
        assertThat(members.countByGroupIdAndStatus(id, GroupMember.Status.ACTIVE)).isEqualTo(2);
        assertThat(number(request("GET", "/groups", null, friendToken), "$[0].id")).isEqualTo(id);
    }

    @Test void malformedAndMissingIdentifiersHaveControlledErrors() throws Exception {
        assertThat(request("GET", "/groups/not-a-number", null, ownerToken).statusCode()).isEqualTo(400);
        assertThat(request("GET", "/groups/9223372036854775808", null, ownerToken).statusCode()).isEqualTo(400);
        assertThat(request("GET", "/groups/9223372036854775807", null, ownerToken).statusCode()).isEqualTo(404);
        assertThat(request("POST", "/invitations/not-a-number/accept", "{}", friendToken).statusCode()).isEqualTo(400);
    }

    @Test void outsidersCannotGuessGroupOrInvitationIds() throws Exception {
        long id = create(); long invitation = invite(id, "friend@example.com");
        for (String token : List.of(friendToken, outsiderToken)) {
            assertThat(request("GET", "/groups/" + id, null, token).statusCode()).isEqualTo(404);
            assertThat(request("PUT", "/groups/" + id, "{\"name\":\"Hacked\"}", token).statusCode()).isEqualTo(404);
            assertThat(request("POST", "/groups/" + id + "/archive", "{}", token).statusCode()).isEqualTo(404);
            assertThat(request("POST", "/groups/" + id + "/invitations", "{\"email\":\"outsider@example.com\"}", token).statusCode()).isEqualTo(404);
            assertThat(request("POST", "/groups/" + id + "/leave", "{}", token).statusCode()).isEqualTo(404);
            assertThat(request("DELETE", "/groups/" + id + "/members/" + owner.getId(), null, token).statusCode()).isEqualTo(404);
            assertThat(request("PUT", "/groups/" + id + "/owner", "{\"userId\":" + outsider.getId() + "}", token).statusCode()).isEqualTo(404);
        }
        for (String action : List.of("accept", "decline")) assertThat(request("POST", "/invitations/" + invitation + "/" + action, "{}", outsiderToken).statusCode()).isEqualTo(404);
        assertThat(request("GET", "/groups", null, null).statusCode()).isEqualTo(401);
        assertThat(request("POST", "/groups", "{\"name\":\"x\"}", null).statusCode()).isEqualTo(401);
    }

    @Test void membersCannotUseOwnerControls() throws Exception {
        long id = create(); join(id);
        assertThat(request("PUT", "/groups/" + id, "{\"name\":\"New name\"}", friendToken).statusCode()).isEqualTo(403);
        assertThat(request("POST", "/groups/" + id + "/archive", "{}", friendToken).statusCode()).isEqualTo(403);
        assertThat(request("POST", "/groups/" + id + "/invitations", "{\"email\":\"outsider@example.com\"}", friendToken).statusCode()).isEqualTo(403);
        assertThat(request("DELETE", "/groups/" + id + "/members/" + owner.getId(), null, friendToken).statusCode()).isEqualTo(403);
        assertThat(request("PUT", "/groups/" + id + "/owner", "{\"userId\":" + friend.getId() + "}", friendToken).statusCode()).isEqualTo(403);
    }

    @Test void validatesRequestsAndPreventsDuplicateInvitationsOrMembers() throws Exception {
        for (String body : List.of("{}", "{\"name\":\"   \"}", "{\"name\":\"" + "a".repeat(101) + "\"}", "{\"name\":\"x\",\"description\":\"" + "a".repeat(501) + "\"}"))
            assertThat(request("POST", "/groups", body, ownerToken).statusCode()).isEqualTo(400);
        long id = create();
        assertThat(request("POST", "/groups/" + id + "/invitations", "{\"email\":\"bad\"}", ownerToken).statusCode()).isEqualTo(400);
        assertThat(request("POST", "/groups/" + id + "/invitations", "{\"email\":\"missing@example.com\"}", ownerToken).statusCode()).isEqualTo(404);
        assertThat(request("POST", "/groups/" + id + "/invitations", "{\"email\":\"owner@example.com\"}", ownerToken).statusCode()).isEqualTo(409);
        join(id);
        assertThat(request("POST", "/groups/" + id + "/invitations", "{\"email\":\"friend@example.com\"}", ownerToken).statusCode()).isEqualTo(409);
        long invitation = invite(id, "outsider@example.com");
        assertThat(invitation).isPositive();
        assertThat(request("POST", "/groups/" + id + "/invitations", "{\"email\":\"OUTSIDER@example.com\"}", ownerToken).statusCode()).isEqualTo(409);
        assertThat(invitations.count()).isEqualTo(2);
    }

    @Test void declineDoesNotGrantAccessAndOwnerCanReinvite() throws Exception {
        long id = create(); long invitation = invite(id, "friend@example.com");
        for (int retry = 0; retry < 2; retry++) assertThat(request("POST", "/invitations/" + invitation + "/decline", "{}", friendToken).statusCode()).isEqualTo(200);
        assertThat(request("GET", "/groups/" + id, null, friendToken).statusCode()).isEqualTo(404);
        assertThat(request("POST", "/invitations/" + invitation + "/accept", "{}", friendToken).statusCode()).isEqualTo(409);
        assertThat(invite(id, "friend@example.com")).isEqualTo(invitation);
        assertThat(request("POST", "/invitations/" + invitation + "/accept", "{}", friendToken).statusCode()).isEqualTo(200);
        assertThat(invitations.count()).isEqualTo(1);
    }

    @Test void renameAndArchivePreserveMembersAndCancelPendingInvitations() throws Exception {
        long id = create(); join(id); long invitation = invite(id, "outsider@example.com");
        var renamed = request("PUT", "/groups/" + id, "{\"name\":\" Renamed \",\"description\":\"Updated\"}", ownerToken);
        assertThat(renamed.statusCode()).isEqualTo(200);
        assertThat((String) JsonPath.read(renamed.body(), "$.group.name")).isEqualTo("Renamed");
        var archived = request("POST", "/groups/" + id + "/archive", "{}", ownerToken);
        assertThat(archived.statusCode()).isEqualTo(200);
        assertThat((Boolean) JsonPath.read(archived.body(), "$.group.archived")).isTrue();
        assertThat((List<?>) JsonPath.read(archived.body(), "$.pendingInvitations")).isEmpty();
        assertThat(request("GET", "/groups/" + id, null, friendToken).statusCode()).isEqualTo(200);
        assertThat(request("GET", "/invitations", null, outsiderToken).body()).isEqualTo("[]");
        assertThat(request("POST", "/invitations/" + invitation + "/accept", "{}", outsiderToken).statusCode()).isEqualTo(409);
        assertThat(request("PUT", "/groups/" + id, "{\"name\":\"x\"}", ownerToken).statusCode()).isEqualTo(409);
        assertThat(request("POST", "/groups/" + id + "/invitations", "{\"email\":\"outsider@example.com\"}", ownerToken).statusCode()).isEqualTo(409);
        assertThat(request("POST", "/groups/" + id + "/leave", "{}", friendToken).statusCode()).isEqualTo(409);
    }

    @Test void leavingAndRemovalPreserveHistoricalRowsAndRejoinUsesSameMembership() throws Exception {
        long id = create(); join(id);
        var original = members.findByGroupIdAndUserId(id, friend.getId()).orElseThrow();
        Long membershipId = original.id;
        assertThat(request("POST", "/groups/" + id + "/leave", "{}", ownerToken).statusCode()).isEqualTo(409);
        assertThat(request("POST", "/groups/" + id + "/leave", "{}", friendToken).statusCode()).isEqualTo(204);
        assertThat(request("GET", "/groups/" + id, null, friendToken).statusCode()).isEqualTo(404);
        var left = members.findByGroupIdAndUserId(id, friend.getId()).orElseThrow();
        assertThat(left.status).isEqualTo(GroupMember.Status.LEFT);
        long oldInvite = invitations.findByGroupIdAndInviteeId(id, friend.getId()).orElseThrow().id;
        assertThat(request("POST", "/invitations/" + oldInvite + "/accept", "{}", friendToken).statusCode()).isEqualTo(200);
        assertThat(request("GET", "/groups/" + id, null, friendToken).statusCode()).isEqualTo(404);
        join(id);
        var rejoined = members.findByGroupIdAndUserId(id, friend.getId()).orElseThrow();
        assertThat(rejoined.id).isEqualTo(membershipId);
        assertThat(rejoined.joinedAt).isEqualTo(original.joinedAt);
        assertThat(request("DELETE", "/groups/" + id + "/members/" + friend.getId(), null, ownerToken).statusCode()).isEqualTo(204);
        assertThat(members.findByGroupIdAndUserId(id, friend.getId()).orElseThrow().status).isEqualTo(GroupMember.Status.REMOVED);
        assertThat(request("GET", "/groups/" + id, null, friendToken).statusCode()).isEqualTo(404);
        assertThat(members.count()).isEqualTo(2);
    }

    @Test void ownershipTransferChangesPermissionsAndAllowsPreviousOwnerToLeave() throws Exception {
        long id = create(); join(id);
        assertThat(request("PUT", "/groups/" + id + "/owner", "{\"userId\":" + outsider.getId() + "}", ownerToken).statusCode()).isEqualTo(400);
        assertThat(request("DELETE", "/groups/" + id + "/members/" + owner.getId(), null, ownerToken).statusCode()).isEqualTo(409);
        var result = request("PUT", "/groups/" + id + "/owner", "{\"userId\":" + friend.getId() + "}", ownerToken);
        assertThat(result.statusCode()).isEqualTo(200);
        assertThat(number(result, "$.group.ownerId")).isEqualTo(friend.getId());
        assertThat((String) JsonPath.read(result.body(), "$.group.role")).isEqualTo("MEMBER");
        assertThat(request("POST", "/groups/" + id + "/archive", "{}", ownerToken).statusCode()).isEqualTo(403);
        assertThat(request("POST", "/groups/" + id + "/leave", "{}", ownerToken).statusCode()).isEqualTo(204);
        assertThat(request("PUT", "/groups/" + id, "{\"name\":\"Friend's group\"}", friendToken).statusCode()).isEqualTo(200);
    }

    @Test void simultaneousAcceptanceCreatesOnlyOneMembership() throws Exception {
        long id = create(); long invitation = invite(id, "friend@example.com");
        var first = CompletableFuture.supplyAsync(() -> uncheckedAccept(invitation));
        var second = CompletableFuture.supplyAsync(() -> uncheckedAccept(invitation));
        assertThat(first.get()).isEqualTo(200); assertThat(second.get()).isEqualTo(200);
        assertThat(members.countByGroupIdAndStatus(id, GroupMember.Status.ACTIVE)).isEqualTo(2);
        assertThat(members.count()).isEqualTo(2);
    }
    int uncheckedAccept(long id) {
        try { return request("POST", "/invitations/" + id + "/accept", "{}", friendToken).statusCode(); }
        catch (Exception error) { throw new RuntimeException(error); }
    }
}
