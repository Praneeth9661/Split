package com.splittracker.expense;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface MonthlyIncomeRepository extends JpaRepository<MonthlyIncome, Long> {
    Optional<MonthlyIncome> findByOwnerEmailAndYearMonth(String ownerEmail, String yearMonth);
}
