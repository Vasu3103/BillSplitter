package com.example.bill_splitter_backend.service;
import com.example.bill_splitter_backend.dto.LoginResponse;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;
import javax.crypto.SecretKey;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class JwtService {
    private static final String ISSUER = "bill-splitter";
    private final SecretKey key;
    private final long lifetimeSeconds;
    public JwtService(@Value("${jwt.secret}") String secret,
                      @Value("${jwt.expiration-seconds:3600}") long lifetimeSeconds) {
        byte[] bytes = Base64.getDecoder().decode(secret);
        if (bytes.length < 32) throw new IllegalArgumentException("JWT_SECRET must contain at least 32 random bytes encoded as Base64");
        if (lifetimeSeconds < 1 || lifetimeSeconds > 86400)
            throw new IllegalArgumentException("JWT lifetime must be between 1 and 86400 seconds");
        this.key = Keys.hmacShaKeyFor(bytes);
        this.lifetimeSeconds = lifetimeSeconds;
    }
    public LoginResponse generateToken(Long userId) {
        Instant now = Instant.now();
        Instant expiry = now.plusSeconds(lifetimeSeconds);
        String token = Jwts.builder().issuer(ISSUER).subject(userId.toString())
            .issuedAt(Date.from(now)).expiration(Date.from(expiry)).signWith(key).compact();
        return new LoginResponse(token, expiry.toEpochMilli());
    }
    public Long extractUserId(String token) {
        return Long.valueOf(Jwts.parser().verifyWith(key).requireIssuer(ISSUER).build()
            .parseSignedClaims(token).getPayload().getSubject());
    }
}
