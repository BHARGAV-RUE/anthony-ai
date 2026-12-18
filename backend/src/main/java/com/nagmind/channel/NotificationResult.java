package com.nagmind.channel;

import com.nagmind.domain.LogStatus;

public record NotificationResult(
        String channel,
        LogStatus status,
        String payloadSummary,
        String responseDetail
) {}
