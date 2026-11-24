package com.example.bill_splitter_backend.security;
import com.example.bill_splitter_backend.entity.User;
import com.example.bill_splitter_backend.repository.UserRepository;
import com.example.bill_splitter_backend.service.JwtService;
import io.jsonwebtoken.JwtException;
import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.IOException;
import java.util.List;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {
    private final JwtService jwt;
    private final UserRepository users;
    public JwtAuthenticationFilter(JwtService jwt, UserRepository users) { this.jwt = jwt; this.users = users; }
    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return request.getMethod().equals("OPTIONS") ||
            request.getServletPath().equals("/api/auth/register") ||
            request.getServletPath().equals("/api/auth/login");
    }
    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        String header = request.getHeader("Authorization");
        if (header == null) { chain.doFilter(request, response); return; }
        if (!header.startsWith("Bearer ")) { SecurityErrors.unauthorized(response); return; }
        User user;
        try {
            Long id = jwt.extractUserId(header.substring(7));
            user = users.findById(id).orElse(null);
        } catch (JwtException | IllegalArgumentException exception) {
            SecurityContextHolder.clearContext();
            SecurityErrors.unauthorized(response);
            return;
        }
        if (user == null) { SecurityErrors.unauthorized(response); return; }
        var authentication = new UsernamePasswordAuthenticationToken(user, null, List.of());
        authentication.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
        SecurityContextHolder.getContext().setAuthentication(authentication);
        chain.doFilter(request, response);
    }
}
