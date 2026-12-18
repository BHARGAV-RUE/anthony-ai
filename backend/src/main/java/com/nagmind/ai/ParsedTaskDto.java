package com.nagmind.ai;

import com.nagmind.domain.Priority;

public record ParsedTaskDto(
        String title,
        String notes,
        String dueTime,
        int repeatIntervalMinutes,
        Priority priority,
        boolean escalationEnabled
) {}
