package com.nagmind.channel;

import com.nagmind.domain.RuntimeSettingsEntity;
import com.nagmind.domain.Task;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestClient;

@Component
public class NtfyChannel implements NotificationChannel {

    private final RestClient restClient;
    private final String topic;
    private final String baseUrl;

    public NtfyChannel(
            RestClient restClient,
            @Value("${nagmind.ntfy.topic:}") String topic,
            @Value("${nagmind.ntfy.base-url:https://ntfy.sh}") String baseUrl
    ) {
        this.restClient = restClient;
        this.topic = topic;
        this.baseUrl = baseUrl.replaceAll("/$", "");
    }

    @Override
    public String channelId() { return "NTFY"; }

    @Override
    public int escalationStep() { return 3; }

    @Override
    public boolean isConfigured() { return StringUtils.hasText(topic); }

    @Override
    public boolean isEnabled(RuntimeSettingsEntity settings) { return settings.isNtfyEnabled(); }

    @Override
    public NotificationResult send(Task task, int step, RuntimeSettingsEntity settings) {
        String body = "URGENT ALARM (Step " + step + "): " + task.getTitle() + " — MacroDroid Alarm Triggered.";

        if (!settings.isNtfyEnabled()) {
            return ChannelRegistry.skipped(channelId(), body, "ntfy.sh channel disabled in runtime settings.");
        }
        if (!isConfigured()) {
            return ChannelRegistry.mocked(channelId(),
                    "POST " + baseUrl + "/<NTFY_TOPIC> [Priority: urgent] -> " + body,
                    "Mock Mode: NTFY_TOPIC blank.");
        }

        String url = baseUrl + "/" + topic;
        return ChannelRegistry.dispatchSafe(channelId(), "POST " + url + " -> " + body, task, () -> {
            String resp = restClient.post()
                    .uri(url)
                    .header("Title", "NagMind URGENT: " + task.getTitle())
                    .header("Priority", "urgent")
                    .header("Tags", "rotating_light,alarm_clock,nagmind")
                    .header("X-NagMind-Trigger", "MACRODROID_ALARM")
                    .body(body)
                    .retrieve()
                    .body(String.class);
            return "ntfy.sh response: " + resp;
        });
    }
}
