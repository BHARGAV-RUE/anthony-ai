package com.nagmind.channel;

import com.nagmind.domain.LogStatus;
import com.nagmind.domain.RuntimeSettingsEntity;
import com.nagmind.domain.Task;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Component
public class ChannelRegistry {

    private final Map<String, NotificationChannel> byId;

    public ChannelRegistry(List<NotificationChannel> channels) {
        this.byId = channels.stream()
                .collect(Collectors.toMap(c -> c.channelId().toUpperCase(), Function.identity()));
    }

    public NotificationChannel resolveForStep(int step, RuntimeSettingsEntity settings) {
        if (step == 1) {
            String provider = settings.getWhatsappProvider().toLowerCase();
            if ("meta".equals(provider)) return byId.get("WHATSAPP_META");
            if ("callmebot".equals(provider)) return byId.get("WHATSAPP_CALLMEBOT");
            return byId.get("MOCK_WHATSAPP");
        }
        if (step == 2) return byId.get("TELEGRAM_CALLMEBOT");
        return byId.get("NTFY");
    }

    public NotificationChannel findById(String channelId) {
        return byId.get(channelId.toUpperCase());
    }

    public static NotificationResult skipped(String channel, String payload, String reason) {
        return new NotificationResult(channel, LogStatus.SKIPPED, payload, reason);
    }

    public static NotificationResult mocked(String channel, String payload, String reason) {
        return new NotificationResult(channel, LogStatus.MOCKED, payload, reason);
    }

    public static NotificationResult dispatchSafe(String channel, String payload, Task ignored, ThrowingSupplier action) {
        try {
            String detail = action.get();
            return new NotificationResult(channel, LogStatus.SUCCESS, payload, detail);
        } catch (Exception ex) {
            return new NotificationResult(channel, LogStatus.FAILED, payload, ex.getMessage());
        }
    }

    @FunctionalInterface
    public interface ThrowingSupplier {
        String get() throws Exception;
    }
}
