package com.nagmind.ai;

public interface AiTaskParser {
    ParseOutcome parse(String naturalLanguageText);

    record ParseOutcome(String mode, String notice, ParsedTaskDto parsed) {}
}
