package com.splittracker.expense;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;

import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

@RestController
@RequestMapping("/api/ai")
public class ExpenseInsightsController {

    private final ExpenseRepository repository;
    private final SplitGroupRepository splitRepository;

    public ExpenseInsightsController(ExpenseRepository repository, SplitGroupRepository splitRepository) {
        this.repository = repository;
        this.splitRepository = splitRepository;
    }

    public record InsightsResponse(
            String month,
            double totalSpent,
            int expenseCount,
            Map<String, Double> categoryTotals,
            String highestCategory,
            double highestCategoryAmount,
            String largestExpense,
            double largestExpenseAmount,
            String suggestion
    ) {}

    @GetMapping("/insights")
    public InsightsResponse getInsights(
            @RequestParam(required = false) String month,
            @RequestParam(required = false) Long splitId,
            @AuthenticationPrincipal UserDetails principal) {

        YearMonth selectedMonth;
        try {
            selectedMonth = (month == null || month.isBlank())
                    ? YearMonth.now()
                    : YearMonth.parse(month.trim());
        } catch (DateTimeParseException exception) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "month must be in YYYY-MM format");
        }

        List<Expense> scopedExpenses;
        if (splitId == null) {
            List<Long> splitIds = splitRepository.findByOwnerEmailOrderByIdAsc(principal.getUsername())
                    .stream().map(SplitGroup::getId).toList();
            scopedExpenses = splitIds.isEmpty() ? List.of() : repository.findBySplitIdInOrderByIdDesc(splitIds);
        } else {
            if (!splitRepository.existsByIdAndOwnerEmail(splitId, principal.getUsername())) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Split not found");
            }
            scopedExpenses = repository.findBySplitIdOrderByIdDesc(splitId);
        }

        List<Expense> monthlyExpenses = scopedExpenses.stream()
                .filter(expense -> expense.getExpenseDate() != null)
                .filter(expense -> YearMonth.from(expense.getExpenseDate()).equals(selectedMonth))
                .toList();

        Map<String, Double> categoryTotals = new TreeMap<>();
        double total = 0.0;

        for (Expense expense : monthlyExpenses) {
            double amount = expense.getAmount();
            total += amount;

            String category = (expense.getCategory() == null
                    || expense.getCategory().isBlank())
                    ? "Other"
                    : expense.getCategory().trim();

            categoryTotals.merge(category, amount, Double::sum);
        }

        String highestCategory = "";
        double highestCategoryAmount = 0.0;

        for (Map.Entry<String, Double> entry : categoryTotals.entrySet()) {
            if (entry.getValue() > highestCategoryAmount) {
                highestCategory = entry.getKey();
                highestCategoryAmount = entry.getValue();
            }
        }

        Expense largest = monthlyExpenses.stream()
                .max(Comparator.comparingDouble(Expense::getAmount))
                .orElse(null);

        String suggestion;
        if (monthlyExpenses.isEmpty()) {
            suggestion = "No expenses recorded for this month yet. Add expenses to get personalized spending insights.";
        } else if (total > 0 && highestCategoryAmount / total >= 0.40) {
            suggestion = highestCategory + " accounts for "
                    + Math.round((highestCategoryAmount / total) * 100)
                    + "% of your recorded spending. Review this category for expenses you may be able to reduce.";
        } else {
            suggestion = "Review your largest and recurring expenses, then set a monthly budget for your main spending categories.";
        }

        // Round monetary values to two decimal places.
        Map<String, Double> roundedCategories = new LinkedHashMap<>();
        categoryTotals.forEach((category, amount) ->
                roundedCategories.put(category, round(amount)));

        return new InsightsResponse(
                selectedMonth.toString(),
                round(total),
                monthlyExpenses.size(),
                roundedCategories,
                highestCategory,
                round(highestCategoryAmount),
                largest == null ? "" : largest.getTitle(),
                largest == null ? 0.0 : round(largest.getAmount()),
                suggestion
        );
    }

    private static double round(double value) {
        return Math.round(value * 100.0) / 100.0;
    }
}
