package com.splittracker.expense;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.YearMonth;
import java.time.format.DateTimeParseException;

@RestController
@RequestMapping("/api/income")
public class MonthlyIncomeController {
    private final MonthlyIncomeRepository repository;

    public MonthlyIncomeController(MonthlyIncomeRepository repository) {
        this.repository = repository;
    }

    public record IncomeRequest(String month, double amount) {}
    public record IncomeResponse(String month, double amount, boolean configured) {}

    @GetMapping
    public IncomeResponse get(
            @RequestParam(required = false) String month,
            @AuthenticationPrincipal UserDetails principal) {
        String selectedMonth = parseMonth(month);
        return repository.findByOwnerEmailAndYearMonth(principal.getUsername(), selectedMonth)
                .map(income -> new IncomeResponse(selectedMonth, income.getAmount(), true))
                .orElseGet(() -> new IncomeResponse(selectedMonth, 0.0, false));
    }

    @PutMapping
    public IncomeResponse put(
            @RequestBody IncomeRequest request,
            @AuthenticationPrincipal UserDetails principal) {
        if (request == null || !Double.isFinite(request.amount()) || request.amount() < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Monthly income must be a non-negative amount.");
        }
        String month = parseMonth(request.month());
        MonthlyIncome income = repository.findByOwnerEmailAndYearMonth(principal.getUsername(), month)
                .orElseGet(() -> new MonthlyIncome(principal.getUsername(), month, request.amount()));
        income.setAmount(request.amount());
        repository.save(income);
        return new IncomeResponse(month, income.getAmount(), true);
    }

    private static String parseMonth(String month) {
        try {
            return (month == null || month.isBlank() ? YearMonth.now() : YearMonth.parse(month.trim())).toString();
        } catch (DateTimeParseException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "month must be in YYYY-MM format");
        }
    }
}
