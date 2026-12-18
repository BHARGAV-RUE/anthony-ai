package com.nagmind.controller;

import com.nagmind.repository.EscalationLogRepository;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/logs")
@CrossOrigin(origins = "*")
public class LogController {

    private final EscalationLogRepository logRepository;

    public LogController(EscalationLogRepository logRepository) {
        this.logRepository = logRepository;
    }

    @GetMapping
    public Map<String, Object> list() {
        return Map.of("logs", logRepository.findTop200ByOrderByCreatedAtDesc());
    }

    @DeleteMapping
    public Map<String, Object> clear() {
        logRepository.deleteAll();
        return Map.of("cleared", true);
    }
}
