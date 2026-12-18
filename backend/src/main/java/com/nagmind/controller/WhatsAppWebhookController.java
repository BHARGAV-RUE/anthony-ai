package com.nagmind.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.nagmind.domain.Task;
import com.nagmind.service.WebhookAckService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api/webhook/whatsapp")
@CrossOrigin(origins = "*")
public class WhatsAppWebhookController {

    private final WebhookAckService webhookAckService;
    private final String verifyToken;

    public WhatsAppWebhookController(
            WebhookAckService webhookAckService,
            @Value("${nagmind.whatsapp.verify-token:nagmind-verify-token}") String verifyToken
    ) {
        this.webhookAckService = webhookAckService;
        this.verifyToken = verifyToken;
    }

    @GetMapping
    public ResponseEntity<String> verify(
            @RequestParam(name = "hub.mode", required = false) String mode,
            @RequestParam(name = "hub.verify_token", required = false) String token,
            @RequestParam(name = "hub.challenge", required = false) String challenge
    ) {
        if ("subscribe".equals(mode) && verifyToken.equals(token)) {
            return ResponseEntity.ok(challenge != null ? challenge : "");
        }
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body("Forbidden");
    }

    @PostMapping
    public Map<String, Object> receive(@RequestBody JsonNode body) {
        String text = body.path("entry").path(0).path("changes").path(0)
                .path("value").path("messages").path(0).path("text").path("body").asText("");
        if (text.isBlank()) {
            text = body.path("text").asText("");
        }

        Optional<Task> updated = webhookAckService.processReply(text);
        if (updated.isPresent()) {
            return Map.of("handled", true, "task", updated.get());
        }
        return Map.of("handled", false);
    }
}
