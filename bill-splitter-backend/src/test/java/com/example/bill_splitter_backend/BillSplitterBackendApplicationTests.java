package com.example.bill_splitter_backend;

import com.example.bill_splitter_backend.repository.UserRepository;
import com.example.bill_splitter_backend.service.JwtService;
import com.jayway.jsonpath.JsonPath;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.net.URI;
import java.net.http.*;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.ActiveProfiles;
import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class BillSplitterBackendApplicationTests {
    @LocalServerPort int port;
    @Autowired UserRepository users;
    @Autowired JwtService jwt;
    private final HttpClient http = HttpClient.newHttpClient();

    @BeforeEach void reset() { users.deleteAll(); }

    private HttpResponse<String> post(String path, String body) throws Exception {
        return http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
            .header("Content-Type", "application/json")
            .POST(HttpRequest.BodyPublishers.ofString(body)).build(), HttpResponse.BodyHandlers.ofString());
    }
    private HttpResponse<String> profile(String token) throws Exception {
        var builder = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/user/profile"));
        if (token != null) builder.header("Authorization", "Bearer " + token);
        return http.send(builder.GET().build(), HttpResponse.BodyHandlers.ofString());
    }
    private void register() throws Exception {
        assertThat(post("/api/auth/register",
            "{\"name\":\" Test User \",\"email\":\"Test@Example.com\",\"password\":\"password123\"}").statusCode()).isEqualTo(201);
    }

    @Test void registerLoginAndProfile() throws Exception {
        register();
        var stored = users.findByEmailIgnoreCase("test@example.com").orElseThrow();
        assertThat(stored.getName()).isEqualTo("Test User");
        assertThat(stored.getEmail()).isEqualTo("test@example.com");
        assertThat(stored.getPassword()).isNotEqualTo("password123").startsWith("$2");
        var login = post("/api/auth/login", "{\"email\":\"TEST@example.com\",\"password\":\"password123\"}");
        assertThat(login.statusCode()).isEqualTo(200);
        String token = JsonPath.read(login.body(), "$.token");
        Number expiry = JsonPath.read(login.body(), "$.expiresAt");
        assertThat(expiry.longValue()).isGreaterThan(System.currentTimeMillis());
        var response = profile(token);
        assertThat(response.statusCode()).isEqualTo(200);
        assertThat((String) JsonPath.read(response.body(), "$.name")).isEqualTo("Test User");
        assertThat(response.body()).doesNotContain("password");
    }

    @Test void duplicateEmailHasConflictIncludingCaseVariants() throws Exception {
        register();
        var response = post("/api/auth/register", "{\"name\":\"Other\",\"email\":\"test@EXAMPLE.com\",\"password\":\"password123\"}");
        assertThat(response.statusCode()).isEqualTo(409);
        assertThat(users.count()).isEqualTo(1);
    }

    @Test void invalidRequestsHaveFieldErrors() throws Exception {
        var response = post("/api/auth/register", "{\"name\":\" \",\"email\":\"invalid\",\"password\":\"short\"}");
        assertThat(response.statusCode()).isEqualTo(400);
        assertThat(response.body()).contains("fieldErrors", "name", "email", "password");
        assertThat(post("/api/auth/login", "{}").statusCode()).isEqualTo(400);
        assertThat(post("/api/auth/login", "{broken").statusCode()).isEqualTo(400);
        assertThat(users.count()).isZero();
    }

    @Test void wrongAndUnknownCredentialsReturnTheSameError() throws Exception {
        register();
        var wrong = post("/api/auth/login", "{\"email\":\"test@example.com\",\"password\":\"wrong\"}");
        var unknown = post("/api/auth/login", "{\"email\":\"unknown@example.com\",\"password\":\"wrong\"}");
        assertThat(wrong.statusCode()).isEqualTo(401);
        assertThat(unknown.statusCode()).isEqualTo(401);
        assertThat(wrong.body()).isEqualTo(unknown.body()).contains("Invalid email or password");
    }

    @Test void missingMalformedTamperedAndExpiredTokensAreRejected() throws Exception {
        register();
        Long id = users.findByEmailIgnoreCase("test@example.com").orElseThrow().getId();
        assertThat(profile(null).statusCode()).isEqualTo(401);
        assertThat(profile("malformed").statusCode()).isEqualTo(401);
        String valid = jwt.generateToken(id).token();
        String tampered = (valid.charAt(0) == 'a' ? "b" : "a") + valid.substring(1);
        assertThat(profile(tampered).statusCode()).isEqualTo(401);
        String expired = Jwts.builder().issuer("bill-splitter").subject(id.toString())
            .expiration(Date.from(Instant.now().minusSeconds(10)))
            .signWith(Keys.hmacShaKeyFor(Base64.getDecoder().decode("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="))).compact();
        assertThat(profile(expired).statusCode()).isEqualTo(401);
        // Rejection must not poison the next request.
        assertThat(profile(valid).statusCode()).isEqualTo(200);
    }

    @Test void tokenForDeletedAccountIsRejected() throws Exception {
        register();
        String token = jwt.generateToken(users.findByEmailIgnoreCase("test@example.com").orElseThrow().getId()).token();
        users.deleteAll();
        assertThat(profile(token).statusCode()).isEqualTo(401);
    }

    @Test void corsAllowsAngularPreflight() throws Exception {
        var response = http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/user/profile"))
            .header("Origin", "http://localhost:4200")
            .header("Access-Control-Request-Method", "GET")
            .header("Access-Control-Request-Headers", "Authorization")
            .method("OPTIONS", HttpRequest.BodyPublishers.noBody()).build(), HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.headers().firstValue("Access-Control-Allow-Origin")).contains("http://localhost:4200");
    }

    @Test void rejectsPasswordBeyondBcryptByteLimit() throws Exception {
        String password = "é".repeat(40);
        var response = post("/api/auth/register", "{\"name\":\"Test\",\"email\":\"test@example.com\",\"password\":\"" + password + "\"}");
        assertThat(response.statusCode()).isEqualTo(400);
        assertThat(users.count()).isZero();
    }
}
