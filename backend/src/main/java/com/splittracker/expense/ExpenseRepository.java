package com.splittracker.expense;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ExpenseRepository extends JpaRepository<Expense, Long> {
    List<Expense> findBySplitIdOrderByIdDesc(Long splitId);
    List<Expense> findBySplitIdInOrderByIdDesc(List<Long> splitIds);
    List<Expense> findBySplitIdIsNull();
}
