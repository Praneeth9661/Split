package com.splittracker.expense;

import jakarta.persistence.*;

@Entity
@Table(name = "monthly_income", uniqueConstraints = @UniqueConstraint(columnNames = {"owner_email", "year_month"}))
public class MonthlyIncome {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name = "owner_email", nullable = false, length = 320)
    private String ownerEmail;
    @Column(name = "year_month", nullable = false, length = 7)
    private String yearMonth;
    @Column(nullable = false)
    private double amount;

    protected MonthlyIncome() {}

    public MonthlyIncome(String ownerEmail, String yearMonth, double amount) {
        this.ownerEmail = ownerEmail;
        this.yearMonth = yearMonth;
        this.amount = amount;
    }

    public Long getId() { return id; }
    public String getOwnerEmail() { return ownerEmail; }
    public String getYearMonth() { return yearMonth; }
    public double getAmount() { return amount; }
    public void setAmount(double amount) { this.amount = amount; }
}
