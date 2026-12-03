package com.splittracker.expense;

import org.springframework.http.HttpStatus;
import org.springframework.lang.NonNull;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.*;

@RestController
@RequestMapping("/api/expenses")
public class ExpenseController {
    private final ExpenseRepository repository;
    private final SplitGroupRepository splitRepository;
    public ExpenseController(ExpenseRepository repository, SplitGroupRepository splitRepository) {
        this.repository = repository;
        this.splitRepository = splitRepository;
    }

    public record ExpenseRequest(String title, double amount, String category, String paidBy, List<String> participants, String expenseDate, Long splitId) {}

    @GetMapping
    public List<Expense> all(
            @RequestParam(required = false) Long splitId,
            @AuthenticationPrincipal UserDetails principal) {
        if (splitId != null) {
            requireSplit(splitId, principal.getUsername());
            return repository.findBySplitIdOrderByIdDesc(splitId);
        }
        List<Long> ownedSplitIds = splitRepository.findByOwnerEmailOrderByIdAsc(principal.getUsername())
                .stream().map(SplitGroup::getId).toList();
        return ownedSplitIds.isEmpty() ? List.of() : repository.findBySplitIdInOrderByIdDesc(ownedSplitIds);
    }

    @PostMapping
    public Expense create(
            @RequestBody ExpenseRequest req,
            @AuthenticationPrincipal UserDetails principal) {
        if (req == null
                || req.title() == null || req.title().isBlank()
                || !Double.isFinite(req.amount()) || req.amount() <= 0
                || req.paidBy() == null || req.paidBy().isBlank() || req.splitId() == null)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Split, title, positive amount and payer are required");
        requireSplit(req.splitId(), principal.getUsername());
        String payer = req.paidBy().trim();
        List<String> people = req.participants() == null
                ? List.of(payer)
                : req.participants().stream()
                        .map(participant -> participant == null ? "" : participant.trim())
                        .filter(participant -> !participant.isBlank())
                        .distinct()
                        .toList();
        if (people.isEmpty()) people = List.of(payer);
        if (!people.contains(payer)) { var copy = new ArrayList<>(people); copy.add(payer); people = copy; }

        LocalDate date;
        try {
            date = req.expenseDate() == null || req.expenseDate().isBlank()
                    ? LocalDate.now()
                    : LocalDate.parse(req.expenseDate().trim());
        } catch (DateTimeParseException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "expenseDate must be in YYYY-MM-DD format");
        }

        String category = req.category() == null || req.category().isBlank()
                ? "Other"
                : req.category().trim();
        return repository.save(new Expense(req.title().trim(), req.amount(), category, payer, String.join(",", people), date, req.splitId()));
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(
            @PathVariable @NonNull Long id,
            @AuthenticationPrincipal UserDetails principal) {
        Expense expense = repository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Expense not found"));
        if (expense.getSplitId() == null
                || !splitRepository.existsByIdAndOwnerEmail(expense.getSplitId(), principal.getUsername())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Expense not found");
        }
        repository.deleteById(id);
    }

    @GetMapping("/balances")
    public Map<String, Double> balances(
            @RequestParam(required = false) Long splitId,
            @AuthenticationPrincipal UserDetails principal) {
        List<Expense> expenses = expensesFor(splitId, principal.getUsername());
        Map<String, Double> net = new TreeMap<>();
        for (Expense e : expenses) {
            String participants = e.getParticipants();
            List<String> people = participants == null
                    ? List.of()
                    : Arrays.stream(participants.split(","))
                            .map(participant -> participant == null ? "" : participant.trim())
                            .filter(participant -> !participant.isBlank())
                            .distinct()
                            .toList();
            if (people.isEmpty()) continue;
            String payer = e.getPaidBy() == null ? "" : e.getPaidBy().trim();
            if (payer.isBlank()) continue;
            double share = e.getAmount() / people.size();
            net.put(payer, net.getOrDefault(payer, 0.0) + e.getAmount());
            for (String person : people) {
                net.put(person, net.getOrDefault(person, 0.0) - share);
            }
        }
        net.replaceAll((person, amount) -> Math.round(amount * 100.0) / 100.0);
        return net;
    }

    private List<Expense> expensesFor(Long splitId, String ownerEmail) {
        if (splitId != null) {
            requireSplit(splitId, ownerEmail);
            return repository.findBySplitIdOrderByIdDesc(splitId);
        }
        List<Long> ownedSplitIds = splitRepository.findByOwnerEmailOrderByIdAsc(ownerEmail)
                .stream().map(SplitGroup::getId).toList();
        return ownedSplitIds.isEmpty() ? List.of() : repository.findBySplitIdInOrderByIdDesc(ownedSplitIds);
    }

    private void requireSplit(Long splitId, String ownerEmail) {
        if (!splitRepository.existsByIdAndOwnerEmail(splitId, ownerEmail)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Split not found");
        }
    }
}
