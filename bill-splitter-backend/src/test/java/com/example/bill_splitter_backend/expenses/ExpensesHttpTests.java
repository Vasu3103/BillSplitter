package com.example.bill_splitter_backend.expenses;

import com.example.bill_splitter_backend.entity.User;
import com.example.bill_splitter_backend.repository.UserRepository;
import com.example.bill_splitter_backend.service.JwtService;
import com.jayway.jsonpath.JsonPath;
import java.math.BigDecimal;
import java.net.URI;
import java.net.http.*;
import java.util.*;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import static org.assertj.core.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = "spring.datasource.url=jdbc:h2:mem:expenses_test;MODE=PostgreSQL;DB_CLOSE_DELAY=-1")
@ActiveProfiles("test")
class ExpensesHttpTests {
    @LocalServerPort int port;
    @Autowired UserRepository users;
    @Autowired JwtService jwt;
    @Autowired JdbcTemplate sql;
    @Autowired ExpenseRepository expenses;
    @Autowired SplitRepository splits;
    final HttpClient http = HttpClient.newHttpClient();
    User alice, bob, cara, outsider;
    String token, bobToken, caraToken, outsiderToken;
    long group;
    @BeforeEach void setup() throws Exception {
        for (String table : List.of("expense_revisions", "settlements", "expense_splits", "expenses", "group_invitations", "group_members", "expense_groups", "users")) sql.update("DELETE FROM " + table);
        alice = users.save(new User("Alice", "alice@example.com", "hash"));
        bob = users.save(new User("Bob", "bob@example.com", "hash"));
        cara = users.save(new User("Cara", "cara@example.com", "hash"));
        outsider = users.save(new User("Outsider", "out@example.com", "hash"));
        token = jwt.generateToken(alice.getId()).token(); bobToken = jwt.generateToken(bob.getId()).token();
        caraToken = jwt.generateToken(cara.getId()).token(); outsiderToken = jwt.generateToken(outsider.getId()).token();
        group = createGroup(); join(group, bob, bobToken); join(group, cara, caraToken);
    }
    long createGroup() throws Exception { return number(request("POST", "/groups", "{\"name\":\"Trip\"}", token), "$.group.id"); }
    void join(long id, User user, String userToken) throws Exception {
        var invitation = request("POST", "/groups/" + id + "/invitations", "{\"email\":\"" + user.getEmail() + "\"}", token);
        assertThat(request("POST", "/invitations/" + number(invitation, "$.id") + "/accept", "{}", userToken).statusCode()).isEqualTo(200);
    }
    HttpResponse<String> request(String method, String path, String body, String userToken) throws Exception {
        var builder = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api" + path)).header("Content-Type", "application/json");
        if (userToken != null) builder.header("Authorization", "Bearer " + userToken);
        return http.send(builder.method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(body)).build(), HttpResponse.BodyHandlers.ofString());
    }
    long number(HttpResponse<String> r, String path) { return ((Number) JsonPath.read(r.body(), path)).longValue(); }
    String body(String total) { return body(total, UUID.randomUUID().toString(), alice.getId(), List.of(cara.getId(), alice.getId(), bob.getId())); }
    String body(String total, String key, long payer, List<Long> participants) {
        return "{\"requestId\":\"" + key + "\",\"description\":\" Dinner \",\"category\":\"FOOD\",\"total\":\"" + total
            + "\",\"currency\":\"INR\",\"expenseDate\":\"2026-10-06\",\"payerId\":" + payer + ",\"participantIds\":" + participants + "}";
    }
    HttpResponse<String> save(String body) throws Exception { return request("POST", "/groups/" + group + "/expenses", body, token); }
    @Test void equalAndRoundedSharesReconcileAndPersist() throws Exception {
        for (String amount : List.of("900", "100", "0.01", "9999999999.99")) {
            var saved = save(body(amount)); assertThat(saved.statusCode()).withFailMessage(saved.body()).isEqualTo(201);
            List<String> values = JsonPath.read(saved.body(), "$.shares[*].amount");
            assertThat(values).hasSize(3);
            assertThat(values.stream().map(BigDecimal::new).reduce(BigDecimal.ZERO, BigDecimal::add)).isEqualByComparingTo(amount);
            if (amount.equals("900")) assertThat(values).containsExactly("300.00", "300.00", "300.00");
            if (amount.equals("100")) assertThat(values).containsExactly("33.34", "33.33", "33.33");
            if (amount.equals("0.01")) assertThat(values).containsExactly("0.01", "0.00", "0.00");
            long id = number(saved, "$.expense.id");
            var read=request("GET", "/expenses/" + id, null, bobToken);
            assertThat(JsonPath.<Object>read(read.body(),"$.expense")).isEqualTo(JsonPath.<Object>read(saved.body(),"$.expense"));
            assertThat(JsonPath.<Object>read(read.body(),"$.shares")).isEqualTo(JsonPath.<Object>read(saved.body(),"$.shares"));
            assertThat(JsonPath.<Boolean>read(read.body(),"$.canEdit")).isFalse();
        }
        assertThat(expenses.count()).isEqualTo(4); assertThat(splits.count()).isEqualTo(12);
    }
    @Test void payerCanBeExcludedAndAnyMemberCanRecord() throws Exception {
        var result = request("POST", "/groups/" + group + "/expenses",
            body("900", UUID.randomUUID().toString(), alice.getId(), List.of(bob.getId(), cara.getId())), bobToken);
        assertThat(result.statusCode()).isEqualTo(201);
        assertThat(number(result, "$.expense.creatorId")).isEqualTo(bob.getId());
        assertThat((List<String>) JsonPath.<List<String>>read(result.body(), "$.shares[*].amount")).containsExactly("450.00", "450.00");
    }
    @Test void invalidRequestsSaveNeitherExpenseNorShares() throws Exception {
        for (String amount : List.of("0", "-1", "1.001", "10000000000", "NaN")) assertThat(save(body(amount)).statusCode()).isEqualTo(400);
        String valid = body("100");
        for (String invalid : List.of("{}", valid.replace(" Dinner ", " "), valid.replace("FOOD", "UNKNOWN"), valid.replace("INR", "USD"),
            valid.replace("2026-10-06", "2026-02-30"), valid.replaceFirst("[a-f0-9]{8}-[a-f0-9-]{27}", "bad-key"),
            body("100", UUID.randomUUID().toString(), outsider.getId(), List.of(alice.getId())),
            body("100", UUID.randomUUID().toString(), alice.getId(), List.of(bob.getId(), bob.getId())),
            body("100", UUID.randomUUID().toString(), alice.getId(), List.of(outsider.getId())),
            body("100", UUID.randomUUID().toString(), alice.getId(), List.of())))
            assertThat(save(invalid).statusCode()).withFailMessage(invalid).isEqualTo(400);
        assertThat(expenses.count()).isZero(); assertThat(splits.count()).isZero();
    }
    @Test void outsidersAndFormerMembersCannotReadOrCreate() throws Exception {
        var saved = save(body("100")); long id = number(saved, "$.expense.id");
        for (String t : Arrays.asList(outsiderToken, null)) {
            int expected = t == null ? 401 : 404;
            assertThat(request("GET", "/expenses/" + id, null, t).statusCode()).isEqualTo(expected);
            assertThat(request("GET", "/groups/" + group + "/expenses", null, t).statusCode()).isEqualTo(expected);
            assertThat(request("POST", "/groups/" + group + "/expenses", body("1"), t).statusCode()).isEqualTo(expected);
        }
        long other = createGroup(); join(other, bob, bobToken);
        var self = request("POST", "/groups/" + other + "/expenses", body("1", UUID.randomUUID().toString(), bob.getId(), List.of(bob.getId())), bobToken);
        assertThat(self.statusCode()).isEqualTo(201);
        assertThat(request("POST", "/groups/" + other + "/leave", "{}", bobToken).statusCode()).isEqualTo(204);
        assertThat(request("GET", "/expenses/" + number(self, "$.expense.id"), null, bobToken).statusCode()).isEqualTo(404);
        assertThat(request("POST", "/groups/" + other + "/expenses", body("1"), bobToken).statusCode()).isEqualTo(404);
        assertThat(request("GET", "/expenses/not-a-number", null, token).statusCode()).isEqualTo(400);
    }
    @Test void retryReturnsOriginalButChangedPayloadOrGroupConflicts() throws Exception {
        String key = UUID.randomUUID().toString(); String original = body("100", key, alice.getId(), List.of(alice.getId(), bob.getId(), cara.getId()));
        var first = save(original); assertThat(first.statusCode()).isEqualTo(201);
        var retry = save(body("100.00", key, alice.getId(), List.of(cara.getId(), bob.getId(), alice.getId())));
        assertThat(retry.statusCode()).isEqualTo(200); assertThat(retry.body()).isEqualTo(first.body());
        assertThat(save(original.replace("\"total\":\"100\"", "\"total\":\"101\"")).statusCode()).isEqualTo(409);
        long other = createGroup();
        assertThat(request("POST", "/groups/" + other + "/expenses", original, token).statusCode()).isEqualTo(409);
        assertThat(expenses.count()).isEqualTo(1); assertThat(splits.count()).isEqualTo(3);
    }
    @Test void simultaneousRetryCreatesOneExpense() throws Exception {
        String original = body("100");
        var first = CompletableFuture.supplyAsync(() -> uncheckedSave(original));
        var second = CompletableFuture.supplyAsync(() -> uncheckedSave(original));
        assertThat(List.of(first.get(), second.get())).containsExactlyInAnyOrder(201, 200);
        assertThat(expenses.count()).isEqualTo(1); assertThat(splits.count()).isEqualTo(3);
    }
    int uncheckedSave(String body) { try { return save(body).statusCode(); } catch (Exception e) { throw new RuntimeException(e); } }
    @Test void paginationIsStableAndIsolatedAndValidatesBounds() throws Exception {
        long first = number(save(body("1")), "$.expense.id");
        long second = number(save(body("2")), "$.expense.id");
        var p0 = request("GET", "/groups/" + group + "/expenses?size=1", null, token);
        assertThat(number(p0, "$.items[0].id")).isEqualTo(second); assertThat(number(p0, "$.totalItems")).isEqualTo(2);
        var p1 = request("GET", "/groups/" + group + "/expenses?size=1&page=1", null, token);
        assertThat(number(p1, "$.items[0].id")).isEqualTo(first);
        long other = createGroup(); assertThat(number(request("GET", "/groups/" + other + "/expenses", null, token), "$.totalItems")).isZero();
        for (String query : List.of("size=0", "size=101", "page=-1", "page=2147483647&size=100", "page=no"))
            assertThat(request("GET", "/groups/" + group + "/expenses?" + query, null, token).statusCode()).isEqualTo(400);
    }
    @Test void archivePreservesHistoryAndAllowsOnlyExistingRetry() throws Exception {
        String original = body("100"); var saved = save(original);
        assertThat(request("POST", "/groups/" + group + "/archive", "{}", token).statusCode()).isEqualTo(200);
        assertThat(save(body("1")).statusCode()).isEqualTo(409); assertThat(save(original).statusCode()).isEqualTo(200);
        assertThat(request("GET", "/expenses/" + number(saved, "$.expense.id"), null, caraToken).statusCode()).isEqualTo(200);
    }
    String value(HttpResponse<String> r, String path) { return JsonPath.read(r.body(), path); }
    String balance(HttpResponse<String> r, Long userId) {
        List<String> values = JsonPath.read(r.body(), "$.members[?(@.userId == " + userId + ")].balance"); return values.get(0);
    }
    @Test void balancesStartAtZeroAndPaymentsOffsetExactly() throws Exception {
        var empty = request("GET", "/groups/" + group + "/balances", null, token);
        assertThat(empty.statusCode()).isEqualTo(200); assertThat(balance(empty, alice.getId())).isEqualTo("0.00");
        assertThat(save(body("900")).statusCode()).isEqualTo(201);
        var initial = request("GET", "/groups/" + group + "/balances", null, bobToken);
        assertThat(balance(initial, alice.getId())).isEqualTo("600.00"); assertThat(balance(initial, bob.getId())).isEqualTo("-300.00");
        assertThat(balance(initial, cara.getId())).isEqualTo("-300.00"); assertThat(value(initial, "$.totalBalance")).isEqualTo("0.00");
        assertThat(save(body("900", UUID.randomUUID().toString(), bob.getId(), List.of(alice.getId(), bob.getId(), cara.getId()))).statusCode()).isEqualTo(201);
        var offset = request("GET", "/groups/" + group + "/balances", null, token);
        assertThat(balance(offset, alice.getId())).isEqualTo("300.00"); assertThat(balance(offset, bob.getId())).isEqualTo("300.00");
        assertThat(balance(offset, cara.getId())).isEqualTo("-600.00"); assertThat(value(offset, "$.totalBalance")).isEqualTo("0.00");
    }
    @Test void explanationsReconcileWithBalancesAndSupportPagination() throws Exception {
        long first = number(save(body("900")), "$.expense.id");
        long second = number(save(body("100")), "$.expense.id");
        var explanation = request("GET", "/groups/" + group + "/balances/" + alice.getId() + "/entries?size=1", null, caraToken);
        assertThat(explanation.statusCode()).withFailMessage(explanation.body()).isEqualTo(200);
        assertThat(value(explanation, "$.member.paid")).isEqualTo("1000.00"); assertThat(value(explanation, "$.member.allocated")).isEqualTo("333.34");
        assertThat(value(explanation, "$.member.balance")).isEqualTo("666.66"); assertThat(number(explanation, "$.totalItems")).isEqualTo(2);
        assertThat(number(explanation, "$.items[0].expense.id")).isEqualTo(second); assertThat(value(explanation, "$.items[0].change")).isEqualTo("66.66");
        var next = request("GET", "/groups/" + group + "/balances/" + alice.getId() + "/entries?size=1&page=1", null, token);
        assertThat(number(next, "$.items[0].expense.id")).isEqualTo(first); assertThat(value(next, "$.items[0].change")).isEqualTo("600.00");
        for (String query : List.of("size=0", "size=101", "page=-1", "page=no", "page=2147483647&size=100"))
            assertThat(request("GET", "/groups/" + group + "/balances/" + alice.getId() + "/entries?" + query, null, token).statusCode()).isEqualTo(400);
    }
    @Test void payerWithoutShareAndTinySharesKeepZeroSum() throws Exception {
        assertThat(save(body("900", UUID.randomUUID().toString(), alice.getId(), List.of(bob.getId(), cara.getId()))).statusCode()).isEqualTo(201);
        assertThat(save(body("0.01")).statusCode()).isEqualTo(201);
        var balances = request("GET", "/groups/" + group + "/balances", null, token);
        assertThat(balance(balances, alice.getId())).isEqualTo("900.00"); assertThat(balance(balances, bob.getId())).isEqualTo("-450.00");
        assertThat(value(balances, "$.totalBalance")).isEqualTo("0.00");
        var explanation = request("GET", "/groups/" + group + "/balances/" + alice.getId() + "/entries", null, token);
        assertThat(value(explanation, "$.items[1].allocated")).isEqualTo("0.00"); assertThat(value(explanation, "$.items[1].change")).isEqualTo("900.00");
    }
    @Test void dashboardKeepsGroupObligationsSeparateIncludingArchivedGroups() throws Exception {
        assertThat(save(body("900")).statusCode()).isEqualTo(201);
        long other = createGroup(); join(other, bob, bobToken);
        assertThat(request("POST", "/groups/" + other + "/expenses", body("1000", UUID.randomUUID().toString(), bob.getId(), List.of(alice.getId(), bob.getId())), token).statusCode()).isEqualTo(201);
        assertThat(request("POST", "/groups/" + group + "/archive", "{}", token).statusCode()).isEqualTo(200);
        var summary = request("GET", "/dashboard/summary", null, token);
        assertThat(summary.statusCode()).withFailMessage(summary.body()).isEqualTo(200);
        assertThat(value(summary, "$.currencies[0].currency")).isEqualTo("INR"); assertThat(value(summary, "$.currencies[0].owed")).isEqualTo("500.00");
        assertThat(value(summary, "$.currencies[0].receivable")).isEqualTo("600.00"); assertThat(value(summary, "$.currencies[0].net")).isEqualTo("100.00");
        assertThat((List<?>) JsonPath.read(summary.body(), "$.groups")).hasSize(2);
        var bobSummary = request("GET", "/dashboard/summary", null, bobToken);
        assertThat(value(bobSummary, "$.currencies[0].owed")).isEqualTo("300.00"); assertThat(value(bobSummary, "$.currencies[0].receivable")).isEqualTo("500.00");
        var unrelated = request("GET", "/dashboard/summary", null, outsiderToken);
        assertThat((List<?>) JsonPath.read(unrelated.body(), "$.groups")).isEmpty(); assertThat((List<?>) JsonPath.read(unrelated.body(), "$.currencies")).isEmpty();
    }
    @Test void balanceAccessRequiresActiveMembershipAndHistoryRetainsFormerMembers() throws Exception {
        assertThat(save(body("1", UUID.randomUUID().toString(), bob.getId(), List.of(bob.getId()))).statusCode()).isEqualTo(201);
        assertThat(request("POST", "/groups/" + group + "/leave", "{}", bobToken).statusCode()).isEqualTo(204);
        for (String t : List.of(bobToken, outsiderToken)) {
            assertThat(request("GET", "/groups/" + group + "/balances", null, t).statusCode()).isEqualTo(404);
            assertThat(request("GET", "/groups/" + group + "/balances/" + alice.getId() + "/entries", null, t).statusCode()).isEqualTo(404);
        }
        var historical = request("GET", "/groups/" + group + "/balances/" + bob.getId() + "/entries", null, token);
        assertThat(value(historical, "$.member.status")).isEqualTo("LEFT"); assertThat(value(historical, "$.member.balance")).isEqualTo("0.00");
        assertThat(number(historical, "$.totalItems")).isEqualTo(1);
        assertThat(request("GET", "/groups/" + group + "/balances/" + outsider.getId() + "/entries", null, token).statusCode()).isEqualTo(404);
        assertThat(request("GET", "/groups/" + group + "/balances", null, null).statusCode()).isEqualTo(401);
        assertThat(request("GET", "/dashboard/summary", null, null).statusCode()).isEqualTo(401);
        assertThat((List<?>) JsonPath.read(request("GET", "/dashboard/summary", null, bobToken).body(), "$.groups")).isEmpty();
    }
    String repayment(String key,Long recipient,String amount) {
        return "{\"requestId\":\""+key+"\",\"recipientId\":"+recipient+",\"amount\":\""+amount+"\",\"currency\":\"INR\",\"settlementDate\":\"2026-10-06\"}";
    }
    HttpResponse<String> repay(String amount,String senderToken) throws Exception {
        return request("POST","/groups/"+group+"/settlements",repayment(UUID.randomUUID().toString(),alice.getId(),amount),senderToken);
    }
    @Test void recipientConfirmationUpdatesBalancesExactlyOnceAndAllowsSettledDeparture() throws Exception {
        save(body("900")); var pending=repay("300",bobToken); assertThat(pending.statusCode()).isEqualTo(201);
        long id=number(pending,"$.id"); assertThat(value(pending,"$.status")).isEqualTo("PENDING");
        assertThat(balance(request("GET","/groups/"+group+"/balances",null,token),bob.getId())).isEqualTo("-300.00");
        assertThat(request("POST","/settlements/"+id+"/confirm","{}",bobToken).statusCode()).isEqualTo(403);
        assertThat(request("POST","/settlements/"+id+"/confirm","{}",caraToken).statusCode()).isEqualTo(403);
        assertThat(request("POST","/settlements/"+id+"/confirm","{}",outsiderToken).statusCode()).isEqualTo(404);
        var confirmed=request("POST","/settlements/"+id+"/confirm","{}",token); assertThat(confirmed.statusCode()).isEqualTo(200);
        assertThat(request("POST","/settlements/"+id+"/confirm","{}",token).body()).isEqualTo(confirmed.body());
        assertThat(request("POST","/settlements/"+id+"/reject","{}",token).statusCode()).isEqualTo(409);
        var balances=request("GET","/groups/"+group+"/balances",null,token);
        assertThat(balance(balances,alice.getId())).isEqualTo("300.00"); assertThat(balance(balances,bob.getId())).isEqualTo("0.00"); assertThat(balance(balances,cara.getId())).isEqualTo("-300.00");
        assertThat(value(balances,"$.totalBalance")).isEqualTo("0.00");
        var entries=request("GET","/groups/"+group+"/balances/"+bob.getId()+"/repayments",null,token);
        assertThat(value(entries,"$.items[0].change")).isEqualTo("300.00");
        assertThat(value(request("GET","/dashboard/summary",null,token),"$.currencies[0].receivable")).isEqualTo("300.00");
        assertThat(request("POST","/groups/"+group+"/leave","{}",bobToken).statusCode()).isEqualTo(204);
        assertThat(request("GET","/settlements/"+id,null,bobToken).statusCode()).isEqualTo(404);
    }
    @Test void rejectionDoesNotChangeBalanceAndPendingPartiesCannotLeave() throws Exception {
        var pending=repay("100",bobToken); long id=number(pending,"$.id");
        assertThat(request("POST","/groups/"+group+"/leave","{}",bobToken).statusCode()).isEqualTo(409);
        assertThat(request("DELETE","/groups/"+group+"/members/"+bob.getId(),null,token).statusCode()).isEqualTo(409);
        assertThat(request("POST","/settlements/"+id+"/reject","{}",bobToken).statusCode()).isEqualTo(403);
        var rejected=request("POST","/settlements/"+id+"/reject","{}",token); assertThat(value(rejected,"$.status")).isEqualTo("REJECTED");
        assertThat(request("POST","/settlements/"+id+"/reject","{}",token).body()).isEqualTo(rejected.body());
        assertThat(request("POST","/settlements/"+id+"/confirm","{}",token).statusCode()).isEqualTo(409);
        assertThat(balance(request("GET","/groups/"+group+"/balances",null,token),bob.getId())).isEqualTo("0.00");
        assertThat(number(request("GET","/groups/"+group+"/balances/"+bob.getId()+"/repayments",null,token),"$.totalItems")).isZero();
        assertThat(request("POST","/groups/"+group+"/leave","{}",bobToken).statusCode()).isEqualTo(204);
    }
    @Test void settlementCreationAndConfirmationRetriesAreConcurrentSafe() throws Exception {
        save(body("900")); String original=repayment(UUID.randomUUID().toString(),alice.getId(),"300");
        var a=CompletableFuture.supplyAsync(()->uncheckedRepayment("/groups/"+group+"/settlements",original,bobToken));
        var b=CompletableFuture.supplyAsync(()->uncheckedRepayment("/groups/"+group+"/settlements",original,bobToken));
        assertThat(List.of(a.get(),b.get())).containsExactlyInAnyOrder(201,200);
        var replay=request("POST","/groups/"+group+"/settlements",original,bobToken); long id=number(replay,"$.id");
        assertThat(request("POST","/groups/"+group+"/settlements",original.replace("\"300\"","\"301\""),bobToken).statusCode()).isEqualTo(409);
        a=CompletableFuture.supplyAsync(()->uncheckedRepayment("/settlements/"+id+"/confirm","{}",token));
        b=CompletableFuture.supplyAsync(()->uncheckedRepayment("/settlements/"+id+"/confirm","{}",token));
        assertThat(a.get()).isEqualTo(200); assertThat(b.get()).isEqualTo(200);
        assertThat(number(request("GET","/groups/"+group+"/settlements",null,token),"$.totalItems")).isEqualTo(1);
        assertThat(balance(request("GET","/groups/"+group+"/balances",null,token),alice.getId())).isEqualTo("300.00");
    }
    int uncheckedRepayment(String path,String body,String sender) { try{return request("POST",path,body,sender).statusCode();}catch(Exception e){throw new RuntimeException(e);} }
    @Test void invalidOrUnrelatedRepaymentsNeverSave() throws Exception {
        for(String amount:List.of("0","-1","1.001","10000000000","NaN"))assertThat(repay(amount,bobToken).statusCode()).isEqualTo(400);
        String key=UUID.randomUUID().toString();
        for(String invalid:List.of("{}",repayment(key,bob.getId(),"1"),repayment(key,outsider.getId(),"1"),repayment(key,alice.getId(),"1").replace("INR","USD"),repayment(key,alice.getId(),"1").replace("2026-10-06","2026-02-30")))
            assertThat(request("POST","/groups/"+group+"/settlements",invalid,bobToken).statusCode()).isEqualTo(400);
        assertThat(repay("1",outsiderToken).statusCode()).isEqualTo(404); assertThat(repay("1",null).statusCode()).isEqualTo(401);
        assertThat(number(request("GET","/groups/"+group+"/settlements",null,token),"$.totalItems")).isZero();
        for(String endpoint:List.of("settlements","settlement-suggestions","activity"))assertThat(request("GET","/groups/"+group+"/"+endpoint,null,outsiderToken).statusCode()).isEqualTo(404);
        assertThat(request("GET","/groups/"+group+"/settlements?size=101",null,token).statusCode()).isEqualTo(400);
    }
    @Test void archivedGroupRejectsNewRepaymentsButRecipientCanFinishExistingPendingRecord() throws Exception {
        save(body("900")); var pending=repay("300",bobToken); long id=number(pending,"$.id");
        assertThat(request("POST","/groups/"+group+"/archive","{}",token).statusCode()).isEqualTo(200);
        assertThat(repay("1",bobToken).statusCode()).isEqualTo(409);
        assertThat(request("POST","/settlements/"+id+"/confirm","{}",token).statusCode()).isEqualTo(200);
        assertThat(request("GET","/settlements/"+id,null,caraToken).statusCode()).isEqualTo(200);
        assertThat(balance(request("GET","/groups/"+group+"/balances",null,token),bob.getId())).isEqualTo("0.00");
    }
    @Test void greedySuggestionsReconcileExactlyAndFlagPendingWithoutSubtractingThem() throws Exception {
        save(body("900")); var suggestion=request("GET","/groups/"+group+"/settlement-suggestions",null,token);
        assertThat(suggestion.statusCode()).isEqualTo(200); assertThat((List<?>)JsonPath.read(suggestion.body(),"$.transfers")).hasSize(2);
        assertThat(value(suggestion,"$.transfers[0].amount")).isEqualTo("300.00"); assertThat(number(suggestion,"$.transfers[0].senderId")).isEqualTo(bob.getId());
        var pending=repay("300",bobToken);
        suggestion=request("GET","/groups/"+group+"/settlement-suggestions",null,token);
        assertThat(value(suggestion,"$.pendingAmount")).isEqualTo("300.00"); assertThat(number(suggestion,"$.pendingCount")).isEqualTo(1);
        assertThat((List<?>)JsonPath.read(suggestion.body(),"$.transfers")).hasSize(2);
        request("POST","/settlements/"+number(pending,"$.id")+"/confirm","{}",token);
        save(body("100")); var current=request("GET","/groups/"+group+"/balances",null,token);
        suggestion=request("GET","/groups/"+group+"/settlement-suggestions",null,token);
        Map<Long,BigDecimal> remaining=new HashMap<>(); for(User u:List.of(alice,bob,cara))remaining.put(u.getId(),new BigDecimal(balance(current,u.getId())));
        List<Map<String,Object>> transfers=JsonPath.read(suggestion.body(),"$.transfers");
        for(var t:transfers){long sender=((Number)t.get("senderId")).longValue(),recipient=((Number)t.get("recipientId")).longValue();var amount=new BigDecimal((String)t.get("amount"));remaining.compute(sender,(k,v)->v.add(amount));remaining.compute(recipient,(k,v)->v.subtract(amount));}
        assertThat(remaining.values()).allMatch(n->n.signum()==0);
    }
    @Test void groupActivityPreservesRecordedAndAnsweredEventsWithPagination() throws Exception {
        save(body("900")); var a=repay("300",bobToken); var b=repay("100",caraToken);
        request("POST","/settlements/"+number(a,"$.id")+"/confirm","{}",token); request("POST","/settlements/"+number(b,"$.id")+"/reject","{}",token);
        var activity=request("GET","/groups/"+group+"/activity",null,bobToken);
        assertThat(activity.statusCode()).withFailMessage(activity.body()).isEqualTo(200); assertThat(number(activity,"$.totalItems")).isEqualTo(5);
        assertThat((List<String>)JsonPath.<List<String>>read(activity.body(),"$.items[*].type")).contains("EXPENSE_CREATED","SETTLEMENT_RECORDED","SETTLEMENT_CONFIRMED","SETTLEMENT_REJECTED");
        assertThat((List<?>)JsonPath.read(request("GET","/groups/"+group+"/activity?size=2&page=1",null,token).body(),"$.items")).hasSize(2);
        assertThat(request("GET","/groups/"+group+"/activity?page=-1",null,token).statusCode()).isEqualTo(400);
    }
    String richer(String total,String method,String... values) {
        String original=body(total); var entries=new ArrayList<String>(); var ids=List.of(alice.getId(),bob.getId(),cara.getId());
        for(int i=0;i<values.length;i++) entries.add("{\"userId\":"+ids.get(i)+",\"value\":\""+values[i]+"\"}");
        return original.substring(0,original.length()-1)+",\"splitMethod\":\""+method+"\",\"splitValues\":["+String.join(",",entries)+"]}";
    }
    String editBody(String expense,long version) { return "{\"expense\":"+expense+",\"expectedVersion\":"+version+",\"reason\":\"Correct receipt\"}"; }
    String voidBody(long version) { return "{\"requestId\":\""+UUID.randomUUID()+"\",\"expectedVersion\":"+version+",\"reason\":\"Duplicate bill\"}"; }
    @Test void richerSplitsReconcileWithStableLargestRemainders() throws Exception {
        for(var input:List.of(richer("100","EXACT","10","20.01","69.99"),richer("100","PERCENTAGE","33.333333","33.333333","33.333334"),richer("100","WEIGHTED","1","2","3"),richer("0.01","WEIGHTED","1","1","1"),richer("9999999999.99","WEIGHTED","9999999999.99","1","1"))) {
            var result=save(input); assertThat(result.statusCode()).withFailMessage(result.body()).isEqualTo(201);
            List<String> amounts=JsonPath.read(result.body(),"$.shares[*].amount");
            assertThat(amounts.stream().map(BigDecimal::new).reduce(BigDecimal.ZERO,BigDecimal::add)).isEqualByComparingTo(value(result,"$.expense.total"));
            if(input.contains("PERCENTAGE")) assertThat(amounts).containsExactly("33.33","33.33","33.34");
            if(input.contains("\"total\":\"100\"")&&input.contains("WEIGHTED")) assertThat(amounts).containsExactly("16.67","33.33","50.00");
            assertThat(save(input).statusCode()).isEqualTo(200);
        }
        assertThat(save(richer("100","EXACT","0","0","100")).statusCode()).isEqualTo(201);
    }
    @Test void invalidSplitRulesRejectAtomically() throws Exception {
        for(var input:List.of(richer("100","EXACT","10","20","69"),richer("100","EXACT","10.001","20","69.999"),richer("100","PERCENTAGE","30","30","30"),richer("100","WEIGHTED","0","1","1"),richer("100","WEIGHTED","-1","1","1"),richer("100","WEIGHTED","1.0000001","1","1"),richer("100","EXACT","100"),richer("100","EQUAL","1","1","1"),richer("100","UNKNOWN","1","1","1"),richer("100","EXACT","10","20","70").replace("\"userId\":"+bob.getId(),"\"userId\":"+alice.getId())))
            assertThat(save(input).statusCode()).withFailMessage(input).isEqualTo(400);
        assertThat(expenses.count()).isZero(); assertThat(sql.queryForObject("SELECT count(*) FROM expense_revisions",Long.class)).isZero();
    }
    @Test void editsRetainOriginalSnapshotAndConfirmedRepaymentsAndRetryIdentity() throws Exception {
        String original=body("900"); long id=number(save(original),"$.expense.id"); var repayment=repay("300",bobToken);
        request("POST","/settlements/"+number(repayment,"$.id")+"/confirm","{}",token);
        String edit=editBody(richer("300","EXACT","100","100","100"),0);
        var result=request("PUT","/expenses/"+id,edit,token); assertThat(result.statusCode()).withFailMessage(result.body()).isEqualTo(200); assertThat(number(result,"$.expense.version")).isEqualTo(1);
        assertThat(request("PUT","/expenses/"+id,edit,token).body()).isEqualTo(result.body());
        assertThat(request("PUT","/expenses/"+id,edit.replace("Correct receipt","Changed reason"),token).statusCode()).isEqualTo(409);
        assertThat(save(original).statusCode()).isEqualTo(200); assertThat(value(save(original),"$.expense.total")).isEqualTo("300.00");
        var balances=request("GET","/groups/"+group+"/balances",null,token);
        assertThat(balance(balances,alice.getId())).isEqualTo("-100.00"); assertThat(balance(balances,bob.getId())).isEqualTo("200.00"); assertThat(balance(balances,cara.getId())).isEqualTo("-100.00");
        assertThat(value(request("GET","/settlements/"+number(repayment,"$.id"),null,token),"$.status")).isEqualTo("CONFIRMED");
        var history=request("GET","/expenses/"+id+"/revisions?size=1&page=1",null,bobToken);
        assertThat(number(history,"$.totalItems")).isEqualTo(2); assertThat(value(history,"$.items[0].snapshot.expense.total")).isEqualTo("900.00");
        assertThat((List<String>)JsonPath.<List<String>>read(history.body(),"$.items[0].snapshot.shares[*].amount")).containsExactly("300.00","300.00","300.00");
        assertThat(value(request("GET","/dashboard/summary",null,token),"$.currencies[0].owed")).isEqualTo("100.00");
        assertThat(request("GET","/expenses/"+id+"/revisions?size=101",null,token).statusCode()).isEqualTo(400);
    }
    @Test void concurrentEditsRejectOneAndShareOnlyChangesAdvanceVersion() throws Exception {
        long id=number(save(body("900")),"$.expense.id"); String a=editBody(body("600"),0),b=editBody(body("300"),0);
        var first=CompletableFuture.supplyAsync(()->uncheckedEdit(id,a)); var second=CompletableFuture.supplyAsync(()->uncheckedEdit(id,b));
        assertThat(List.of(first.get(),second.get())).containsExactlyInAnyOrder(200,409);
        var current=request("GET","/expenses/"+id,null,token); String total=value(current,"$.expense.total");
        String shares=editBody(richer(total,"WEIGHTED","1","2","3"),1);
        assertThat(number(request("PUT","/expenses/"+id,shares,token),"$.expense.version")).isEqualTo(2);
        String same=editBody(richer(total,"WEIGHTED","1","2","3"),2);
        assertThat(number(request("PUT","/expenses/"+id,same,token),"$.expense.version")).isEqualTo(3);
        assertThat(number(request("GET","/expenses/"+id+"/revisions",null,token),"$.totalItems")).isEqualTo(4);
    }
    int uncheckedEdit(long id,String body) { try{return request("PUT","/expenses/"+id,body,token).statusCode();}catch(Exception e){throw new RuntimeException(e);} }
    @Test void creatorOrOwnerCanChangeWhileOtherMembersAndArchivedGroupsCannot() throws Exception {
        long id=number(request("POST","/groups/"+group+"/expenses",body("900"),bobToken),"$.expense.id");
        assertThat(request("PUT","/expenses/"+id,editBody(body("600"),0),caraToken).statusCode()).isEqualTo(403);
        assertThat(request("PUT","/expenses/"+id,editBody(body("600"),0),outsiderToken).statusCode()).isEqualTo(404);
        assertThat(request("GET","/expenses/"+id+"/revisions",null,outsiderToken).statusCode()).isEqualTo(404);
        assertThat(request("POST","/expenses/"+id+"/void",voidBody(0),caraToken).statusCode()).isEqualTo(403);
        assertThat(request("PUT","/expenses/"+id,editBody(body("600"),0),bobToken).statusCode()).isEqualTo(200);
        assertThat(request("PUT","/expenses/"+id,editBody(body("300"),1),token).statusCode()).isEqualTo(200);
        assertThat(request("POST","/groups/"+group+"/archive","{}",token).statusCode()).isEqualTo(200);
        assertThat(request("PUT","/expenses/"+id,editBody(body("900"),2),token).statusCode()).isEqualTo(409);
        assertThat(request("POST","/expenses/"+id+"/void",voidBody(2),token).statusCode()).isEqualTo(409);
        assertThat(JsonPath.<Boolean>read(request("GET","/expenses/"+id,null,token).body(),"$.canEdit")).isFalse();
    }
    @Test void voidPreservesSharesAndRepaymentsButExcludesExpenseFromEveryLedger() throws Exception {
        long id=number(save(body("900")),"$.expense.id"); var repayment=repay("300",bobToken); request("POST","/settlements/"+number(repayment,"$.id")+"/confirm","{}",token);
        String body=voidBody(0); var result=request("POST","/expenses/"+id+"/void",body,token);
        assertThat(result.statusCode()).withFailMessage(result.body()).isEqualTo(200); assertThat(JsonPath.<Boolean>read(result.body(),"$.expense.voided")).isTrue();
        assertThat(request("POST","/expenses/"+id+"/void",body,token).body()).isEqualTo(result.body());
        assertThat(request("POST","/expenses/"+id+"/void",voidBody(1),token).statusCode()).isEqualTo(409);
        assertThat(request("PUT","/expenses/"+id,editBody(body("900"),1),token).statusCode()).isEqualTo(409);
        assertThat(expenses.count()).isEqualTo(1); assertThat(splits.count()).isEqualTo(3);
        var balances=request("GET","/groups/"+group+"/balances",null,token); assertThat(balance(balances,alice.getId())).isEqualTo("-300.00"); assertThat(balance(balances,bob.getId())).isEqualTo("300.00"); assertThat(balance(balances,cara.getId())).isEqualTo("0.00");
        assertThat(number(request("GET","/groups/"+group+"/balances/"+alice.getId()+"/entries",null,token),"$.totalItems")).isZero();
        assertThat(value(request("GET","/dashboard/summary",null,token),"$.currencies[0].owed")).isEqualTo("300.00");
        assertThat(number(request("GET","/groups/"+group+"/expenses",null,token),"$.totalItems")).isEqualTo(1);
    }
    @Test void correctionsCannotReopenAFormerMembersObligation() throws Exception {
        String original=body("900"); long id=number(save(original),"$.expense.id"); var repayment=repay("300",bobToken); request("POST","/settlements/"+number(repayment,"$.id")+"/confirm","{}",token);
        assertThat(request("POST","/groups/"+group+"/leave","{}",bobToken).statusCode()).isEqualTo(204);
        assertThat(request("PUT","/expenses/"+id,editBody(body("600"),0),token).statusCode()).isEqualTo(409);
        assertThat(request("POST","/expenses/"+id+"/void",voidBody(0),token).statusCode()).isEqualTo(409);
        var metadata=request("PUT","/expenses/"+id,editBody(original.replace(" Dinner ","Corrected dinner"),0),token);
        assertThat(metadata.statusCode()).withFailMessage(metadata.body()).isEqualTo(200); assertThat(number(metadata,"$.expense.version")).isEqualTo(1);
        assertThat(balance(request("GET","/groups/"+group+"/balances",null,token),bob.getId())).isEqualTo("0.00");
        assertThat(request("GET","/expenses/"+id+"/revisions",null,bobToken).statusCode()).isEqualTo(404);
    }
    @Test void activityFiltersUseImmutableEventFieldsAndValidateInputs() throws Exception {
        long id=number(save(body("900")),"$.expense.id"); var correction=body("600").replace(" Dinner ","New rent").replace("FOOD","RENT");
        assertThat(request("PUT","/expenses/"+id,editBody(correction,0),token).statusCode()).isEqualTo(200);
        var food=request("GET","/groups/"+group+"/activity?category=FOOD&type=EXPENSE_CREATED",null,token); assertThat(number(food,"$.totalItems")).isEqualTo(1); assertThat(value(food,"$.items[0].description")).isEqualTo("Dinner"); assertThat(value(food,"$.items[0].amount")).isEqualTo("900.00");
        assertThat(number(request("GET","/groups/"+group+"/activity?category=RENT&type=EXPENSE_EDITED&memberId="+alice.getId(),null,token),"$.totalItems")).isEqualTo(1);
        assertThat(number(request("GET","/groups/"+group+"/activity?memberId="+cara.getId(),null,token),"$.totalItems")).isZero();
        assertThat(number(request("GET","/groups/"+group+"/activity?from=2000-01-01&to=2000-01-02",null,token),"$.totalItems")).isZero();
        for(String query:List.of("type=BAD","category=BAD","from=2026-10-07&to=2026-10-06","from=bad","memberId="+outsider.getId())) assertThat(request("GET","/groups/"+group+"/activity?"+query,null,token).statusCode()).isEqualTo(400);
    }
    @Test void outstandingBalancesPreventDepartureAndOffsetExpensesAllowIt() throws Exception {
        assertThat(save(body("900")).statusCode()).isEqualTo(201);
        assertThat(request("POST", "/groups/" + group + "/leave", "{}", bobToken).statusCode()).isEqualTo(409);
        assertThat(request("DELETE", "/groups/" + group + "/members/" + bob.getId(), null, token).statusCode()).isEqualTo(409);
        assertThat(save(body("900", UUID.randomUUID().toString(), bob.getId(), List.of(alice.getId(), bob.getId(), cara.getId()))).statusCode()).isEqualTo(201);
        assertThat(save(body("900", UUID.randomUUID().toString(), cara.getId(), List.of(alice.getId(), bob.getId(), cara.getId()))).statusCode()).isEqualTo(201);
        assertThat(request("POST", "/groups/" + group + "/leave", "{}", bobToken).statusCode()).isEqualTo(204);
        assertThat(save(body("1", UUID.randomUUID().toString(), bob.getId(), List.of(alice.getId()))).statusCode()).isEqualTo(400);
        assertThat(save(body("1", UUID.randomUUID().toString(), alice.getId(), List.of(bob.getId()))).statusCode()).isEqualTo(400);
        assertThat(expenses.count()).isEqualTo(3); assertThat(splits.count()).isEqualTo(9);
    }
}
