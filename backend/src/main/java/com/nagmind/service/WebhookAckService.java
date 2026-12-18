package com.nagmind.service;

import com.nagmind.domain.Task;
import com.nagmind.domain.TaskStatus;
import com.nagmind.repository.TaskRepository;
import org.springframework.stereotype.Service;

import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class WebhookAckService {

    private static final Pattern DONE_PATTERN = Pattern.compile("^(?:done|complete|finished|ok)(?:\\s+#?(\\d+))?$");
    private static final Pattern SNOOZE_PATTERN = Pattern.compile("^(?:snooze|later)(?:\\s+(\\d+)\\s*(m|min|h|hr)?)?(?:\\s+#?(\\d+))?$");

    private final TaskRepository taskRepository;
    private final TaskService taskService;

    public WebhookAckService(TaskRepository taskRepository, TaskService taskService) {
        this.taskRepository = taskRepository;
        this.taskService = taskService;
    }

    public Optional<Task> processReply(String rawText) {
        if (rawText == null || rawText.isBlank()) return Optional.empty();
        String clean = rawText.trim().toLowerCase();

        Matcher doneMatcher = DONE_PATTERN.matcher(clean);
        if (doneMatcher.matches()) {
            Long id = doneMatcher.group(1) != null ? Long.parseLong(doneMatcher.group(1)) : findLatestActiveTaskId();
            return id == null ? Optional.empty() : Optional.of(taskService.markDone(id, "WHATSAPP_WEBHOOK"));
        }

        Matcher snoozeMatcher = SNOOZE_PATTERN.matcher(clean);
        if (snoozeMatcher.matches()) {
            int qty = snoozeMatcher.group(1) != null ? Integer.parseInt(snoozeMatcher.group(1)) : 10;
            String unit = snoozeMatcher.group(2) != null ? snoozeMatcher.group(2) : "m";
            int mins = unit.startsWith("h") ? qty * 60 : qty;
            Long id = snoozeMatcher.group(3) != null ? Long.parseLong(snoozeMatcher.group(3)) : findLatestActiveTaskId();
            return id == null ? Optional.empty() : Optional.of(taskService.snooze(id, mins, "WHATSAPP_WEBHOOK"));
        }

        return Optional.empty();
    }

    private Long findLatestActiveTaskId() {
        List<Task> active = taskRepository.findByStatusIn(List.of(TaskStatus.ACTIVE, TaskStatus.SNOOZED));
        return active.stream()
                .max(Comparator.comparing(t -> t.getLastEscalatedAt() != null ? t.getLastEscalatedAt() : t.getCreatedAt()))
                .map(Task::getId)
                .orElse(null);
    }
}
