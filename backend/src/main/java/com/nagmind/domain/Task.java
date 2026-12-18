package com.nagmind.domain;

import jakarta.persistence.*;
import java.time.OffsetDateTime;
import java.time.ZoneId;

@Entity
@Table(name = "tasks")
public class Task {

    public static final ZoneId KOLKATA = ZoneId.of("Asia/Kolkata");

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 255)
    private String title;

    @Column(length = 1000)
    private String notes = "";

    @Column(nullable = false)
    private OffsetDateTime dueTime;

    @Column(nullable = false)
    private int repeatIntervalMinutes = 10;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Priority priority = Priority.MEDIUM;

    @Column(nullable = false)
    private boolean escalationEnabled = true;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private TaskStatus status = TaskStatus.ACTIVE;

    @Column(nullable = false)
    private int currentEscalationStep = 0;

    private OffsetDateTime snoozedUntil;
    private OffsetDateTime lastEscalatedAt;

    @Column(nullable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now(KOLKATA);

    private OffsetDateTime completedAt;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }

    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }

    public OffsetDateTime getDueTime() { return dueTime; }
    public void setDueTime(OffsetDateTime dueTime) { this.dueTime = dueTime; }

    public int getRepeatIntervalMinutes() { return repeatIntervalMinutes; }
    public void setRepeatIntervalMinutes(int repeatIntervalMinutes) { this.repeatIntervalMinutes = repeatIntervalMinutes; }

    public Priority getPriority() { return priority; }
    public void setPriority(Priority priority) { this.priority = priority; }

    public boolean isEscalationEnabled() { return escalationEnabled; }
    public void setEscalationEnabled(boolean escalationEnabled) { this.escalationEnabled = escalationEnabled; }

    public TaskStatus getStatus() { return status; }
    public void setStatus(TaskStatus status) { this.status = status; }

    public int getCurrentEscalationStep() { return currentEscalationStep; }
    public void setCurrentEscalationStep(int currentEscalationStep) { this.currentEscalationStep = currentEscalationStep; }

    public OffsetDateTime getSnoozedUntil() { return snoozedUntil; }
    public void setSnoozedUntil(OffsetDateTime snoozedUntil) { this.snoozedUntil = snoozedUntil; }

    public OffsetDateTime getLastEscalatedAt() { return lastEscalatedAt; }
    public void setLastEscalatedAt(OffsetDateTime lastEscalatedAt) { this.lastEscalatedAt = lastEscalatedAt; }

    public OffsetDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(OffsetDateTime createdAt) { this.createdAt = createdAt; }

    public OffsetDateTime getCompletedAt() { return completedAt; }
    public void setCompletedAt(OffsetDateTime completedAt) { this.completedAt = completedAt; }
}
