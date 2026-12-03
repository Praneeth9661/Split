package com.splittracker.expense;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;

import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@DataJpaTest
class SplitGroupPersistenceTest {
    @Autowired
    private ExpenseRepository expenseRepository;

    @Autowired
    private SplitGroupRepository splitGroupRepository;

    @Test
    void expensesAreQueriedOnlyFromTheirSplit() {
        SplitGroup trip = splitGroupRepository.save(new SplitGroup("Trip", "Aravind"));
        SplitGroup dinner = splitGroupRepository.save(new SplitGroup("Dinner", "Aravind"));
        expenseRepository.save(new Expense("Taxi", 200, "Travel", "Aravind", "Aravind,Ravi",
                LocalDate.of(2026, 11, 28), trip.getId()));
        expenseRepository.save(new Expense("Food", 100, "Food", "Aravind", "Aravind,Ravi",
                LocalDate.of(2026, 11, 28), dinner.getId()));

        List<Expense> tripExpenses = expenseRepository.findBySplitIdOrderByIdDesc(trip.getId());

        assertThat(tripExpenses).hasSize(1);
        assertThat(tripExpenses.get(0).getTitle()).isEqualTo("Taxi");
        assertThat(tripExpenses.get(0).getSplitId()).isEqualTo(trip.getId());
    }
}
