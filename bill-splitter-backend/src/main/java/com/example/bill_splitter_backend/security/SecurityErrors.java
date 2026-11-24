package com.example.bill_splitter_backend.security;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
public final class SecurityErrors {
    private SecurityErrors() {}
    public static void unauthorized(HttpServletResponse response) throws IOException {
        response.setStatus(401);
        response.setHeader("WWW-Authenticate", "Bearer");
        response.setContentType("application/json");
        response.getWriter().write("{\"status\":401,\"message\":\"Please log in again\",\"fieldErrors\":{}}");
    }
}
