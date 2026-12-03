package com.splittracker.expense;

import jakarta.persistence.*;
import java.time.LocalDate;

@Entity
public class Expense {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String title;
    private double amount;
    private String category;
    private String paidBy;
    @Column(length = 1000)
    private String participants;
    private LocalDate expenseDate;
    private Long splitId;

    public Expense() {}
    public Expense(String title, double amount, String category, String paidBy, String participants, LocalDate expenseDate) {
        this(title, amount, category, paidBy, participants, expenseDate, null);
    }
    public Expense(String title, double amount, String category, String paidBy, String participants, LocalDate expenseDate, Long splitId) {
        this.title = title; this.amount = amount; this.category = category; this.paidBy = paidBy;
        this.participants = participants; this.expenseDate = expenseDate; this.splitId = splitId;
    }
    public Long getId() { return id; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public double getAmount() { return amount; }
    public void setAmount(double amount) { this.amount = amount; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public String getPaidBy() { return paidBy; }
    public void setPaidBy(String paidBy) { this.paidBy = paidBy; }
    public String getParticipants() { return participants; }
    public void setParticipants(String participants) { this.participants = participants; }
    public LocalDate getExpenseDate() { return expenseDate; }
    public void setExpenseDate(LocalDate expenseDate) { this.expenseDate = expenseDate; }
    public Long getSplitId() { return splitId; }
    public void setSplitId(Long splitId) { this.splitId = splitId; }
}
