package com.nagmind.controller;

import com.nagmind.domain.RuntimeSettingsEntity;
import com.nagmind.service.IntegrationStatusService;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api")
@CrossOrigin(origins = "*")
public class SettingsController {

    private final IntegrationStatusService statusService;

    public SettingsController(IntegrationStatusService statusService) {
        this.statusService = statusService;
    }

    @GetMapping("/settings")
    public Map<String, Object> getSettings() {
        return Map.of(
                "settings", statusService.getSettings(),
                "integrations", statusService.buildStatusCards()
        );
    }

    @PutMapping("/settings")
    public Map<String, Object> updateSettings(@RequestBody RuntimeSettingsEntity incoming) {
        RuntimeSettingsEntity updated = statusService.updateSettings(incoming);
        return Map.of(
                "settings", updated,
                "integrations", statusService.buildStatusCards()
        );
    }

    @PostMapping("/channels/{channelId}/test")
    public Map<String, Object> testChannel(@PathVariable String channelId) {
        return Map.of("log", statusService.sendTestPing(channelId));
    }
}
