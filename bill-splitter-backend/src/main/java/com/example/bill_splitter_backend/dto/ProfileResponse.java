package com.example.bill_splitter_backend.dto;
import com.example.bill_splitter_backend.entity.User;
public record ProfileResponse(Long id, String name, String email) {
    public static ProfileResponse from(User user) {
        return new ProfileResponse(user.getId(), user.getName(), user.getEmail());
    }
}
