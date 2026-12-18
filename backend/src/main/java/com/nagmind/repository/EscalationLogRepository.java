package com.nagmind.repository;

import com.nagmind.domain.EscalationLog;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface EscalationLogRepository extends JpaRepository<EscalationLog, Long> {
    List<EscalationLog> findTop200ByOrderByCreatedAtDesc();
}
