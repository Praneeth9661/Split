package com.splittracker.expense;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/api/splits")
public class SplitGroupController {
    private final SplitGroupRepository repository;
    private final UserAccountRepository users;

    public SplitGroupController(SplitGroupRepository repository, UserAccountRepository users) {
        this.repository = repository;
        this.users = users;
    }

    public record SplitGroupRequest(String name, String ownerName) {}

    @GetMapping
    public List<SplitGroup> all(@AuthenticationPrincipal UserDetails principal) {
        return repository.findByOwnerEmailOrderByIdAsc(principal.getUsername());
    }

    @PostMapping
    public SplitGroup create(
            @RequestBody SplitGroupRequest request,
            @AuthenticationPrincipal UserDetails principal) {
        if (request == null || request.name() == null || request.name().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Split name is required");
        }
        UserAccount owner = users.findByEmail(principal.getUsername())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Account not found"));
        SplitGroup split = new SplitGroup(request.name().trim(), owner.getDisplayName());
        split.setOwnerEmail(owner.getEmail());
        return repository.save(split);
    }
}
