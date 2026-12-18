package com.nagmind.channel;

import com.nagmind.domain.RuntimeSettingsEntity;
import com.nagmind.domain.Task;
import org.springframework.stereotype.Component;

@Component
public class MockNotificationChannel implements NotificationChannel {

    @Override
    public String channelId() { return "MOCK_WHATSAPP"; }

    @Override
    public int escalationStep() { return 1; }

    @Override
    public boolean isConfigured() { return true; }

    @Override
    public boolean isEnabled(RuntimeSettingsEntity settings) { return settings.isWhatsappEnabled(); }

    @Override
    public NotificationResult send(Task task, int step, RuntimeSettingsEntity settings) {
        String msg = "[NagMind Step " + step + " | " + task.getPriority() + "] " + task.getTitle();
        if (!settings.isWhatsappEnabled() || "disabled".equalsIgnoreCase(settings.getWhatsappProvider())) {
            return ChannelRegistry.skipped(channelId(), msg, "WhatsApp channel disabled.");
        }
        return ChannelRegistry.mocked(channelId(), "WhatsApp Mock -> " + msg,
                "Mock Mode active (WHATSAPP_PROVIDER=" + settings.getWhatsappProvider() + ").");
    }
}
