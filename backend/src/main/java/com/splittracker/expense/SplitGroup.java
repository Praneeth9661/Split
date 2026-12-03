package com.splittracker.expense;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;

@Entity
public class SplitGroup {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String name;
    private String ownerName;
    @Column(length = 320)
    private String ownerEmail;

    public SplitGroup() {}

    public SplitGroup(String name, String ownerName) {
        this.name = name;
        this.ownerName = ownerName;
    }

    public Long getId() { return id; }
    public String getName() { return name; }
    public String getOwnerName() { return ownerName; }
    @JsonIgnore
    public String getOwnerEmail() { return ownerEmail; }
    public void setOwnerEmail(String ownerEmail) { this.ownerEmail = ownerEmail; }
}
