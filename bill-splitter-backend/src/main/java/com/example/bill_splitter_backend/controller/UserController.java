package com.example.bill_splitter_backend.controller;
import com.example.bill_splitter_backend.dto.ProfileResponse;
import com.example.bill_splitter_backend.entity.User;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/user")
public class UserController {
    @GetMapping("/profile")
    public ProfileResponse profile(@AuthenticationPrincipal User user) {
        return ProfileResponse.from(user);
    }
}
