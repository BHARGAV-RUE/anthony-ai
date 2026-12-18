package com.nagmind.controller;

import com.nagmind.ai.ParsedTaskDto;
import com.nagmind.domain.EscalationLog;
import com.nagmind.domain.Task;
import com.nagmind.service.TaskService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/tasks")
@CrossOrigin(origins = "*")
public class TaskController {

    private final TaskService taskService;

    public TaskController(TaskService taskService) {
        this.taskService = taskService;
    }

    @GetMapping
    public Map<String, Object> list() {
        return Map.of("tasks", taskService.listAll());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> create(@RequestBody ParsedTaskDto input) {
        Task created = taskService.create(input);
        return Map.of("task", created);
    }

    @PostMapping("/{id}/done")
    public Map<String, Object> done(@PathVariable Long id) {
        return Map.of("task", taskService.markDone(id, "USER_ACK"));
    }

    @PostMapping("/{id}/snooze")
    public Map<String, Object> snooze(@PathVariable Long id, @RequestBody(required = false) Map<String, Integer> body) {
        int mins = body != null && body.get("minutes") != null ? body.get("minutes") : 10;
        return Map.of("task", taskService.snooze(id, mins, "USER_ACK"));
    }

    @PostMapping("/{id}/trigger-alert")
    public Map<String, Object> triggerAlert(@PathVariable Long id) {
        EscalationLog log = taskService.triggerTestAlert(id);
        return Map.of("log", log);
    }

    @DeleteMapping("/{id}")
    public Map<String, Object> delete(@PathVariable Long id) {
        taskService.delete(id);
        return Map.of("deletedId", id);
    }
}
