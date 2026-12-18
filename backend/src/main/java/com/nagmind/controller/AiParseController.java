package com.nagmind.controller;

import com.nagmind.ai.AiTaskParser;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/ai")
@CrossOrigin(origins = "*")
public class AiParseController {

    private final AiTaskParser aiTaskParser;

    public AiParseController(AiTaskParser aiTaskParser) {
        this.aiTaskParser = aiTaskParser;
    }

    @PostMapping("/parse")
    public ResponseEntity<?> parse(@RequestBody Map<String, String> body) {
        String text = body.getOrDefault("text", "").trim();
        if (text.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Please provide text to parse."));
        }
        AiTaskParser.ParseOutcome outcome = aiTaskParser.parse(text);
        return ResponseEntity.ok(Map.of(
                "mode", outcome.mode(),
                "notice", outcome.notice(),
                "parsed", outcome.parsed()
        ));
    }
}
