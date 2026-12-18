package com.nagmind.channel;

import com.nagmind.domain.RuntimeSettingsEntity;
import com.nagmind.domain.Task;

/**
 * Pluggable interface for all escalation channels (WhatsApp, Telegram VoIP, ntfy.sh, Twilio, etc.).
 * New providers can be registered as Spring beans without touching core scheduler logic.
 */
public interface NotificationChannel {
    String channelId();
    int escalationStep();
    boolean isConfigured();
    boolean isEnabled(RuntimeSettingsEntity settings);
    NotificationResult send(Task task, int step, RuntimeSettingsEntity settings);
}
