package com.nagmind.controller;

import com.nagmind.service.EscalationScheduler;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/cron")
@CrossOrigin(origins = "*")
public class CronTriggerController {

    private final EscalationScheduler scheduler;
    private final String cronSecret;

    public CronTriggerController(
            EscalationScheduler scheduler,
            @Value("${nagmind.cron.secret:}") String cronSecret
    ) {
        this.scheduler = scheduler;
        this.cronSecret = cronSecret;
    }

    @PostMapping("/tick")
    public ResponseEntity<?> tick(@RequestHeader(name = "X-Cron-Secret", required = false) String headerSecret) {
        if (StringUtils.hasText(cronSecret) && !cronSecret.equals(headerSecret)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Invalid X-Cron-Secret"));
        }
        int triggered = scheduler.runEscalationTick();
        return ResponseEntity.ok(Map.of("triggered", triggered));
    }
}
