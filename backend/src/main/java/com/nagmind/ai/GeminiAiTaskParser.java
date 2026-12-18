package com.nagmind.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nagmind.domain.Priority;
import com.nagmind.domain.Task;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestClient;

import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class GeminiAiTaskParser implements AiTaskParser {

    private static final Logger log = LoggerFactory.getLogger(GeminiAiTaskParser.class);

    private final RestClient restClient;
    private final ObjectMapper objectMapper;
    private final String apiKey;
    private final String model;

    public GeminiAiTaskParser(
            RestClient restClient,
            ObjectMapper objectMapper,
            @Value("${nagmind.gemini.api-key:}") String apiKey,
            @Value("${nagmind.gemini.model:gemini-2.5-flash}") String model
    ) {
        this.restClient = restClient;
        this.objectMapper = objectMapper;
        this.apiKey = apiKey;
        this.model = model;
    }

    public boolean isConfigured() {
        return StringUtils.hasText(apiKey);
    }

    @Override
    public ParseOutcome parse(String text) {
        if (!isConfigured()) {
            log.info("GEMINI_API_KEY missing — parsing locally in Mock Mode.");
            return new ParseOutcome(
                    "MOCKED",
                    "GEMINI_API_KEY is not set — parsed locally in Mock Mode.",
                    fallbackParse(text)
            );
        }

        String nowIst = OffsetDateTime.now(Task.KOLKATA).format(DateTimeFormatter.ISO_OFFSET_DATE_TIME);
        String prompt = """
                Convert this casual reminder into strict JSON with fields:
                title (string), notes (string), dueTime (ISO-8601 timestamp with +05:30 Asia/Kolkata offset),
                repeatIntervalMinutes (integer 1..1440), priority (LOW|MEDIUM|HIGH|CRITICAL), escalationEnabled (boolean).
                Current Asia/Kolkata timestamp: %s
                User input: "%s"
                """.formatted(nowIst, text);

        Map<String, Object> body = Map.of(
                "contents", List.of(Map.of("parts", List.of(Map.of("text", prompt)))),
                "generationConfig", Map.of("responseMimeType", "application/json")
        );

        String url = "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent?key=" + apiKey;
        String responseJson = restClient.post()
                .uri(url)
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .retrieve()
                .body(String.class);

        try {
            JsonNode root = objectMapper.readTree(responseJson);
            String rawText = root.path("candidates").path(0).path("content").path("parts").path(0).path("text").asText();
            JsonNode parsedNode = objectMapper.readTree(rawText);

            Priority priority = Priority.MEDIUM;
            try {
                priority = Priority.valueOf(parsedNode.path("priority").asText("MEDIUM").toUpperCase());
            } catch (IllegalArgumentException ignored) {}

            ParsedTaskDto dto = new ParsedTaskDto(
                    parsedNode.path("title").asText(text),
                    parsedNode.path("notes").asText(""),
                    parsedNode.path("dueTime").asText(nowIst),
                    Math.max(1, Math.min(1440, parsedNode.path("repeatIntervalMinutes").asInt(10))),
                    priority,
                    parsedNode.path("escalationEnabled").asBoolean(true)
            );
            return new ParseOutcome("GEMINI", "Parsed with Gemini (" + model + ").", dto);
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to parse Gemini JSON response: " + ex.getMessage(), ex);
        }
    }

    private ParsedTaskDto fallbackParse(String text) {
        String lower = text.toLowerCase();
        int repeat = 10;
        Matcher m = Pattern.compile("every\\s+(\\d+)\\s*(?:min|minute|minutes|m)\\b").matcher(lower);
        if (m.find()) {
            repeat = Math.max(1, Math.min(1440, Integer.parseInt(m.group(1))));
        }

        Priority priority = Priority.MEDIUM;
        if (lower.matches(".*\\b(critical|urgent|emergency|asap)\\b.*")) {
            priority = Priority.CRITICAL;
        } else if (lower.matches(".*\\b(nag|high|important|deadline|submit)\\b.*")) {
            priority = Priority.HIGH;
        }

        String dueIso = OffsetDateTime.now(Task.KOLKATA).plusMinutes(15).format(DateTimeFormatter.ISO_OFFSET_DATE_TIME);
        String title = text.replaceAll("(?i)^(nag me|remind me|alert me)\\s*", "").trim();
        if (title.isEmpty()) title = text;

        return new ParsedTaskDto(title, "Parsed in local Mock Mode", dueIso, repeat, priority, true);
    }
}
