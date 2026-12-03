package com.splittracker.expense;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDate;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest({ExpenseController.class, ExpenseInsightsController.class, SplitGroupController.class, MonthlyIncomeController.class})
@WithMockUser(username = "test@example.com")
class ExpenseControllerTest {
    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ExpenseRepository repository;

    @MockitoBean
    private SplitGroupRepository splitRepository;

    @MockitoBean
    private UserAccountRepository userRepository;

    @MockitoBean
    private MonthlyIncomeRepository incomeRepository;

    @Test
    void createSplitRequiresAndNormalizesNameAndOwner() throws Exception {
        when(splitRepository.save(any(SplitGroup.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(userRepository.findByEmail("test@example.com"))
                .thenReturn(java.util.Optional.of(new UserAccount("Test User", "test@example.com", "hash")));

        mockMvc.perform(post("/api/splits").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":" Weekend trip ","ownerName":" Aravind "}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Weekend trip"))
                .andExpect(jsonPath("$.ownerName").value("Test User"));
    }

    @Test
    void groupedExpensesAndBalancesUseOnlySelectedSplit() throws Exception {
        when(splitRepository.existsByIdAndOwnerEmail(1L, "test@example.com")).thenReturn(true);
        when(repository.findBySplitIdOrderByIdDesc(1L)).thenReturn(List.of(
                new Expense("Dinner", 300, "Food", "Aravind", "Aravind,Ravi", LocalDate.of(2026, 11, 28), 1L)));

        mockMvc.perform(get("/api/expenses").param("splitId", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].title").value("Dinner"))
                .andExpect(jsonPath("$[0].splitId").value(1));

        mockMvc.perform(get("/api/expenses/balances").param("splitId", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.Aravind").value(150.0))
                .andExpect(jsonPath("$.Ravi").value(-150.0));
    }

    @Test
    void monthlyIncomeIsScopedToTheSignedInAccount() throws Exception {
        when(incomeRepository.findByOwnerEmailAndYearMonth("test@example.com", "2026-11"))
                .thenReturn(java.util.Optional.empty());
        when(incomeRepository.save(any(MonthlyIncome.class))).thenAnswer(invocation -> invocation.getArgument(0));

        mockMvc.perform(put("/api/income").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"month":"2026-11","amount":45000}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.month").value("2026-11"))
                .andExpect(jsonPath("$.amount").value(45000))
                .andExpect(jsonPath("$.configured").value(true));
    }

    @Test
    void createNormalizesPayerParticipantsCategoryAndDate() throws Exception {
        when(splitRepository.existsByIdAndOwnerEmail(1L, "test@example.com")).thenReturn(true);
        when(repository.save(any(Expense.class))).thenAnswer(invocation -> invocation.getArgument(0));

        mockMvc.perform(post("/api/expenses").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title": " Dinner ",
                                  "amount": 300,
                                  "category": " ",
                                  "paidBy": " Aravind ",
                                  "participants": ["Ravi", " Aravind ", "Ravi"],
                                  "expenseDate": "2026-11-28",
                                  "splitId": 1
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Dinner"))
                .andExpect(jsonPath("$.category").value("Other"))
                .andExpect(jsonPath("$.paidBy").value("Aravind"))
                .andExpect(jsonPath("$.participants").value("Ravi,Aravind"));
    }

    @Test
    void createRejectsInvalidAmount() throws Exception {
        mockMvc.perform(post("/api/expenses").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"title":"Dinner","amount":0,"paidBy":"Aravind","participants":[]}
                                """))
                .andExpect(status().isBadRequest());
    }

    @Test
    void createRejectsInvalidDate() throws Exception {
        when(splitRepository.existsByIdAndOwnerEmail(1L, "test@example.com")).thenReturn(true);
        mockMvc.perform(post("/api/expenses").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"title":"Dinner","amount":100,"paidBy":"Aravind","participants":["Aravind"],"expenseDate":"28-11-2026","splitId":1}
                                """))
                .andExpect(status().isBadRequest());
    }

    @Test
    void insightsSummarizeExpensesForSelectedMonth() throws Exception {
        when(splitRepository.existsByIdAndOwnerEmail(1L, "test@example.com")).thenReturn(true);
        when(repository.findBySplitIdOrderByIdDesc(1L)).thenReturn(List.of(
                new Expense("Dinner", 300, "Food", "Aravind", "Aravind,Ravi", LocalDate.of(2026, 11, 28), 1L),
                new Expense("Bus", 100, "Travel", "Ravi", "Ravi", LocalDate.of(2026, 10, 5), 1L)));

        mockMvc.perform(get("/api/ai/insights").param("month", "2026-11").param("splitId", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.month").value("2026-11"))
                .andExpect(jsonPath("$.totalSpent").value(300.0))
                .andExpect(jsonPath("$.expenseCount").value(1))
                .andExpect(jsonPath("$.highestCategory").value("Food"))
                .andExpect(jsonPath("$.largestExpense").value("Dinner"));
    }

    @Test
    void insightsRejectInvalidMonth() throws Exception {
        mockMvc.perform(get("/api/ai/insights").param("month", "November 2026"))
                .andExpect(status().isBadRequest());
    }
}
