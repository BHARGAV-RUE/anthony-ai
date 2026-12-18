package com.nagmind.domain;

import jakarta.persistence.*;
import java.time.OffsetDateTime;

@Entity
@Table(name = "escalation_logs")
public class EscalationLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Long taskId;

    @Column(nullable = false, length = 255)
    private String taskTitle;

    @Column(nullable = false)
    private int stepNumber;

    @Column(nullable = false, length = 64)
    private String channel;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private LogStatus status;

    @Column(nullable = false, length = 1000)
    private String payloadSummary;

    @Column(nullable = false, length = 1000)
    private String responseDetail;

    @Column(nullable = false)
    private OffsetDateTime createdAt = OffsetDateTime.now(Task.KOLKATA);

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public Long getTaskId() { return taskId; }
    public void setTaskId(Long taskId) { this.taskId = taskId; }

    public String getTaskTitle() { return taskTitle; }
    public void setTaskTitle(String taskTitle) { this.taskTitle = taskTitle; }

    public int getStepNumber() { return stepNumber; }
    public void setStepNumber(int stepNumber) { this.stepNumber = stepNumber; }

    public String getChannel() { return channel; }
    public void setChannel(String channel) { this.channel = channel; }

    public LogStatus getStatus() { return status; }
    public void setStatus(LogStatus status) { this.status = status; }

    public String getPayloadSummary() { return payloadSummary; }
    public void setPayloadSummary(String payloadSummary) { this.payloadSummary = payloadSummary; }

    public String getResponseDetail() { return responseDetail; }
    public void setResponseDetail(String responseDetail) { this.responseDetail = responseDetail; }

    public OffsetDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(OffsetDateTime createdAt) { this.createdAt = createdAt; }
}
