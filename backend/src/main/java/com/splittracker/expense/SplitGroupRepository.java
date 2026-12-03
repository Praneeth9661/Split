package com.splittracker.expense;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface SplitGroupRepository extends JpaRepository<SplitGroup, Long> {
    List<SplitGroup> findByOwnerEmailOrderByIdAsc(String ownerEmail);
    List<SplitGroup> findByOwnerEmailIsNull();
    Optional<SplitGroup> findByIdAndOwnerEmail(Long id, String ownerEmail);
    boolean existsByIdAndOwnerEmail(Long id, String ownerEmail);
}
