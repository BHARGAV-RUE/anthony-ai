package com.nagmind.service;

import com.nagmind.channel.ChannelRegistry;
import com.nagmind.channel.NotificationChannel;
import com.nagmind.channel.NotificationResult;
import com.nagmind.domain.*;
import com.nagmind.repository.EscalationLogRepository;
import com.nagmind.repository.TaskRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.List;

/**
 * 1-minute persistent escalation scheduler ("Nag Mode").
 * Step 1 (T=0m): WhatsApp
 * Step 2 (T+10m): Telegram VoIP Call
 * Step 3 (T+20m): ntfy.sh Urgent Alarm for Android MacroDroid
 */
@Service
public class EscalationScheduler {

    private static final Logger log = LoggerFactory.getLogger(EscalationScheduler.class);

    private final TaskRepository taskRepository;
    private final EscalationLogRepository logRepository;
    private final IntegrationStatusService settingsService;
    private final ChannelRegistry channelRegistry;

    public EscalationScheduler(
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

    @Scheduled(fixedRate = 60_000)
    @Transactional
    public int runEscalationTick() {
        OffsetDateTime now = OffsetDateTime.now(Task.KOLKATA);
        RuntimeSettingsEntity settings = settingsService.getSettings();
        List<Task> candidates = taskRepository.findByStatusIn(List.of(TaskStatus.ACTIVE, TaskStatus.SNOOZED));
        int triggered = 0;

        for (Task task : candidates) {
            if (task.getStatus() == TaskStatus.SNOOZED) {
                if (task.getSnoozedUntil() == null || now.isBefore(task.getSnoozedUntil())) {
                    continue;
                }
                task.setStatus(TaskStatus.ACTIVE);
                task.setSnoozedUntil(null);
            }

            if (now.isBefore(task.getDueTime())) {
                continue;
            }

            long overdueMinutes = Duration.between(task.getDueTime(), now).toMinutes();
            int targetStep = 1;
            if (task.isEscalationEnabled()) {
                if (overdueMinutes >= settings.getStep3DelayMinutes()) {
                    targetStep = 3;
                } else if (overdueMinutes >= settings.getStep2DelayMinutes()) {
                    targetStep = 2;
                } else if (overdueMinutes >= settings.getStep1DelayMinutes()) {
                    targetStep = 1;
                } else {
                    continue;
                }
            }

            if (task.getLastEscalatedAt() != null) {
                long minsSinceLast = Duration.between(task.getLastEscalatedAt(), now).toMinutes();
                boolean steppingUp = targetStep > task.getCurrentEscalationStep();
                if (!steppingUp && minsSinceLast < Math.max(1, task.getRepeatIntervalMinutes())) {
                    continue;
                }
                if (!task.isEscalationEnabled() && task.getCurrentEscalationStep() >= 1) {
                    continue;
                }
            }

            NotificationChannel channel = channelRegistry.resolveForStep(targetStep, settings);
            NotificationResult result = channel.send(task, targetStep, settings);

            task.setCurrentEscalationStep(targetStep);
            task.setLastEscalatedAt(now);
            taskRepository.save(task);

            EscalationLog entry = new EscalationLog();
            entry.setTaskId(task.getId());
            entry.setTaskTitle(task.getTitle());
            entry.setStepNumber(targetStep);
            entry.setChannel(result.channel());
            entry.setStatus(result.status());
            entry.setPayloadSummary(result.payloadSummary());
            entry.setResponseDetail(result.responseDetail());
            logRepository.save(entry);
            triggered++;
        }

        if (triggered > 0) {
            log.info("Escalation tick triggered {} alert(s).", triggered);
        }
        return triggered;
    }
}
