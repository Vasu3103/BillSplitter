package com.example.bill_splitter_backend.service;
import com.example.bill_splitter_backend.dto.LoginResponse;
import com.example.bill_splitter_backend.entity.User;
import com.example.bill_splitter_backend.repository.UserRepository;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AuthService {
    private final UserRepository users;
    private final PasswordEncoder passwords;
    private final JwtService jwt;
    private final String dummyHash;
    public AuthService(UserRepository users, PasswordEncoder passwords, JwtService jwt) {
        this.users = users;
        this.passwords = passwords;
        this.jwt = jwt;
        this.dummyHash = passwords.encode("dummy-password-for-timing");
    }
    private String normalize(String email) { return email.strip().toLowerCase(Locale.ROOT); }
    private void validatePasswordBytes(String password) {
        if (password.getBytes(StandardCharsets.UTF_8).length > 72)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Password must be at most 72 UTF-8 bytes");
    }
    @Transactional
    public User register(String name, String email, String password) {
        validatePasswordBytes(password);
        String normalized = normalize(email);
        if (users.existsByEmailIgnoreCase(normalized))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email already registered");
        return users.saveAndFlush(new User(name.strip(), normalized, passwords.encode(password)));
    }
    public LoginResponse login(String email, String password) {
        validatePasswordBytes(password);
        User user = users.findByEmailIgnoreCase(normalize(email)).orElse(null);
        // Do a BCrypt comparison even for unknown accounts.
        boolean matches = passwords.matches(password, user == null ? dummyHash : user.getPassword());
        if (user == null || !matches)
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid email or password");
        return jwt.generateToken(user.getId());
    }
}
