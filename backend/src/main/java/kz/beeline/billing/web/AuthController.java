package kz.beeline.billing.web;

import jakarta.validation.Valid;
import kz.beeline.billing.dto.Dtos.*;
import kz.beeline.billing.service.AuthService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final AuthService auth;

    public AuthController(AuthService auth) { this.auth = auth; }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public AuthResponse register(@Valid @RequestBody RegisterRequest r) { return auth.register(r); }

    @PostMapping("/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest r) { return auth.login(r); }

    @PostMapping("/question")
    public QuestionResponse question(@Valid @RequestBody QuestionRequest r) { return auth.question(r.phone()); }

    @PostMapping("/reset")
    public AuthResponse reset(@Valid @RequestBody ResetRequest r) { return auth.reset(r); }
}
