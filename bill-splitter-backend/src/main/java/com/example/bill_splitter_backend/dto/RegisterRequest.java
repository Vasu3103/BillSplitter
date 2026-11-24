package com.example.bill_splitter_backend.dto;
import jakarta.validation.constraints.*;
public record RegisterRequest(
    @NotBlank @Size(max = 100) String name,
    @NotBlank @Email @Size(max = 254) String email,
    @NotBlank @Size(min = 8, max = 72) String password) {}
