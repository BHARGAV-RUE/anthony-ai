package com.nagmind.repository;

import com.nagmind.domain.Task;
import com.nagmind.domain.TaskStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface TaskRepository extends JpaRepository<Task, Long> {
    List<Task> findAllByOrderByCreatedAtDesc();
    List<Task> findByStatusIn(List<TaskStatus> statuses);
}
