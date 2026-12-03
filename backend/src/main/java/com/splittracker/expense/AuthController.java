package com.splittracker.expense;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.transaction.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");

    private final UserAccountRepository users;
    private final SplitGroupRepository splits;
    private final ExpenseRepository expenses;
    private final PasswordEncoder passwordEncoder;
    private final AuthenticationManager authenticationManager;
    private final SecurityContextRepository securityContextRepository;

    public AuthController(
            UserAccountRepository users,
            SplitGroupRepository splits,
            ExpenseRepository expenses,
            PasswordEncoder passwordEncoder,
            AuthenticationManager authenticationManager,
            SecurityContextRepository securityContextRepository) {
        this.users = users;
        this.splits = splits;
        this.expenses = expenses;
        this.passwordEncoder = passwordEncoder;
        this.authenticationManager = authenticationManager;
        this.securityContextRepository = securityContextRepository;
    }

    public record RegisterRequest(String displayName, String email, String password) {}
    public record LoginRequest(String email, String password) {}
    public record UserResponse(String displayName, String email, List<Long> ownedSplitIds) {}
    public record CsrfResponse(String token) {}

    @GetMapping("/csrf")
    public CsrfResponse csrf(CsrfToken csrfToken) {
        return new CsrfResponse(csrfToken.getToken());
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public UserResponse register(@RequestBody RegisterRequest request) {
        if (request == null || request.displayName() == null || request.displayName().isBlank()
                || request.displayName().trim().length() > 100
                || request.email() == null || request.email().trim().length() > 320
                || !EMAIL_PATTERN.matcher(request.email().trim()).matches()
                || request.password() == null || request.password().length() < 12
                || request.password().getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Enter a name, valid email and a password of at least 12 characters.");
        }

        String email = request.email().trim().toLowerCase(Locale.ROOT);
        if (users.existsByEmail(email)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "An account with this email already exists.");
        }

        boolean firstAccount = users.count() == 0;
        UserAccount account = users.save(new UserAccount(
                request.displayName().trim(),
                email,
                passwordEncoder.encode(request.password())));

        if (firstAccount) {
            var legacySplits = splits.findByOwnerEmailIsNull();
            legacySplits.forEach(split -> split.setOwnerEmail(email));
            splits.saveAll(legacySplits);

            if (legacySplits.size() == 1) {
                assignUnlinkedExpenses(legacySplits.get(0));
            } else if (legacySplits.isEmpty()) {
                var unlinkedExpenses = expenses.findBySplitIdIsNull();
                if (!unlinkedExpenses.isEmpty()) {
                    SplitGroup defaultSplit = splits.save(new SplitGroup("My expenses", account.getDisplayName()));
                    defaultSplit.setOwnerEmail(email);
                    splits.save(defaultSplit);
                    unlinkedExpenses.forEach(expense -> expense.setSplitId(defaultSplit.getId()));
                    expenses.saveAll(unlinkedExpenses);
                }
            }
        }

        return response(account);
    }

    @PostMapping("/login")
    public UserResponse login(
            @RequestBody LoginRequest request,
            HttpServletRequest servletRequest,
            HttpServletResponse servletResponse) {
        if (request == null || request.email() == null || request.password() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Email and password are required.");
        }

        String email = request.email().trim().toLowerCase(Locale.ROOT);
        Authentication authentication;
        try {
            authentication = authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(email, request.password()));
        } catch (AuthenticationException exception) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid email or password.");
        }
        if (servletRequest.getSession(false) != null) {
            servletRequest.changeSessionId();
        }
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(authentication);
        SecurityContextHolder.setContext(context);
        securityContextRepository.saveContext(context, servletRequest, servletResponse);

        return response(users.findByEmail(email).orElseThrow());
    }

    @GetMapping("/me")
    public UserResponse me(@AuthenticationPrincipal UserDetails principal) {
        return response(users.findByEmail(principal.getUsername()).orElseThrow());
    }

    private void assignUnlinkedExpenses(SplitGroup split) {
        var unlinkedExpenses = expenses.findBySplitIdIsNull();
        unlinkedExpenses.forEach(expense -> expense.setSplitId(split.getId()));
        expenses.saveAll(unlinkedExpenses);
    }

    private UserResponse response(UserAccount account) {
        List<Long> ownedSplitIds = splits.findByOwnerEmailOrderByIdAsc(account.getEmail())
                .stream().map(SplitGroup::getId).toList();
        return new UserResponse(account.getDisplayName(), account.getEmail(), ownedSplitIds);
    }
}
