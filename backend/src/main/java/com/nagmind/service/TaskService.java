package com.nagmind.service;

import com.nagmind.ai.ParsedTaskDto;
import com.nagmind.channel.ChannelRegistry;
import com.nagmind.channel.NotificationChannel;
import com.nagmind.channel.NotificationResult;
import com.nagmind.domain.*;
import com.nagmind.repository.EscalationLogRepository;
import com.nagmind.repository.TaskRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;

@Service
public class TaskService {

    private final TaskRepository taskRepository;
    private final EscalationLogRepository logRepository;
    private final IntegrationStatusService settingsService;
    private final ChannelRegistry channelRegistry;

    public TaskService(
            TaskRepository taskRepository,
            EscalationLogRepository logRepository,
            IntegrationStatusService settingsService,
            ChannelRegistry channelRegistry
    ) {
        this.taskRepository = taskRepository;
        this.logRepository = logRepository;
        this.settingsService = settingsService;
        this.channelRegistry = channelRegistry;
    }

    public List<Task> listAll() {
        return taskRepository.findAllByOrderByCreatedAtDesc();
    }

    @Transactional
    public Task create(ParsedTaskDto input) {
        Task task = new Task();
        task.setTitle(input.title().trim());
        task.setNotes(input.notes() == null ? "" : input.notes().trim());
        task.setDueTime(OffsetDateTime.parse(input.dueTime()));
        task.setRepeatIntervalMinutes(Math.max(1, Math.min(1440, input.repeatIntervalMinutes())));
        task.setPriority(input.priority() != null ? input.priority() : Priority.MEDIUM);
        task.setEscalationEnabled(input.escalationEnabled());
        task.setStatus(TaskStatus.ACTIVE);
        return taskRepository.save(task);
    }

    @Transactional
    public Task markDone(Long id, String sourceChannel) {
        Task task = taskRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Task not found: " + id));
        task.setStatus(TaskStatus.DONE);
        task.setSnoozedUntil(null);
        task.setCompletedAt(OffsetDateTime.now(Task.KOLKATA));
        taskRepository.save(task);

        EscalationLog log = new EscalationLog();
        log.setTaskId(task.getId());
        log.setTaskTitle(task.getTitle());
        log.setStepNumber(task.getCurrentEscalationStep());
        log.setChannel(sourceChannel);
        log.setStatus(LogStatus.SUCCESS);
        log.setPayloadSummary("Marked DONE");
        log.setResponseDetail("All further escalation stopped.");
        logRepository.save(log);
        return task;
    }

    @Transactional
    public Task snooze(Long id, int minutes, String sourceChannel) {
        Task task = taskRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Task not found: " + id));
        int safeMins = Math.max(1, Math.min(1440, minutes));
        OffsetDateTime until = OffsetDateTime.now(Task.KOLKATA).plusMinutes(safeMins);

        task.setStatus(TaskStatus.SNOOZED);
        task.setSnoozedUntil(until);
        task.setCurrentEscalationStep(0);
        taskRepository.save(task);

        EscalationLog log = new EscalationLog();
        log.setTaskId(task.getId());
        log.setTaskTitle(task.getTitle());
        log.setStepNumber(0);
        log.setChannel(sourceChannel);
        log.setStatus(LogStatus.SUCCESS);
        log.setPayloadSummary("Snoozed for " + safeMins + "m until " + until);
        log.setResponseDetail("Escalation paused until snooze expires.");
        logRepository.save(log);
        return task;
    }

    @Transactional
    public EscalationLog triggerTestAlert(Long id) {
        Task task = taskRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Task not found: " + id));
        RuntimeSettingsEntity settings = settingsService.getSettings();
        int nextStep = Math.min(3, task.getCurrentEscalationStep() + 1);
        NotificationChannel channel = channelRegistry.resolveForStep(nextStep, settings);
        NotificationResult result = channel.send(task, nextStep, settings);

        task.setCurrentEscalationStep(nextStep);
        task.setLastEscalatedAt(OffsetDateTime.now(Task.KOLKATA));
        if (task.getStatus() == TaskStatus.DONE) {
            task.setStatus(TaskStatus.ACTIVE);
            task.setCompletedAt(null);
        }
        taskRepository.save(task);

        EscalationLog log = new EscalationLog();
        log.setTaskId(task.getId());
        log.setTaskTitle(task.getTitle());
        log.setStepNumber(nextStep);
        log.setChannel(result.channel());
        log.setStatus(result.status());
        log.setPayloadSummary(result.payloadSummary());
        log.setResponseDetail(result.responseDetail());
        return logRepository.save(log);
    }

    @Transactional
    public void delete(Long id) {
        taskRepository.deleteById(id);
    }
}
