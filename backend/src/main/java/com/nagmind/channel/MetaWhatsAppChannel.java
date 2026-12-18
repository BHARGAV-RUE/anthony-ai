package com.nagmind.channel;

import com.nagmind.domain.RuntimeSettingsEntity;
import com.nagmind.domain.Task;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestClient;

import java.util.Map;

@Component
public class MetaWhatsAppChannel implements NotificationChannel {

    private final RestClient restClient;
    private final String token;
    private final String phoneId;
    private final String myPhone;

    public MetaWhatsAppChannel(
            RestClient restClient,
            @Value("${nagmind.whatsapp.token:}") String token,
            @Value("${nagmind.whatsapp.phone-id:}") String phoneId,
            @Value("${nagmind.user.phone:}") String myPhone
    ) {
        this.restClient = restClient;
        this.token = token;
        this.phoneId = phoneId;
        this.myPhone = myPhone;
    }

    @Override
    public String channelId() { return "WHATSAPP_META"; }

    @Override
    public int escalationStep() { return 1; }

    @Override
    public boolean isConfigured() {
        return StringUtils.hasText(token) && StringUtils.hasText(phoneId) && StringUtils.hasText(myPhone);
    }

    @Override
    public boolean isEnabled(RuntimeSettingsEntity settings) {
        return settings.isWhatsappEnabled() && "meta".equalsIgnoreCase(settings.getWhatsappProvider());
    }

    @Override
    public NotificationResult send(Task task, int step, RuntimeSettingsEntity settings) {
        String msg = "[NagMind Step " + step + " | " + task.getPriority() + "] " + task.getTitle()
                + ". Reply \"done\" or \"snooze 15\".";

        if (!settings.isWhatsappEnabled() || "disabled".equalsIgnoreCase(settings.getWhatsappProvider())) {
            return ChannelRegistry.skipped(channelId(), msg, "WhatsApp channel disabled in runtime settings.");
        }
        if (!isConfigured()) {
            return ChannelRegistry.mocked(channelId(), "Meta WA -> " + myPhone + ": " + msg,
                    "Mock Mode: WHATSAPP_TOKEN, WHATSAPP_PHONE_ID, or MY_PHONE_NUMBER blank.");
        }

        String normalizedPhone = myPhone.replaceAll("[^0-9]", "");
        String url = "https://graph.facebook.com/v20.0/" + phoneId + "/messages";
        Map<String, Object> payload = Map.of(
                "messaging_product", "whatsapp",
                "to", normalizedPhone,
                "type", "text",
                "text", Map.of("body", msg)
        );

        return ChannelRegistry.dispatchSafe(channelId(), msg, task, () -> {
            String resp = restClient.post()
                    .uri(url)
                    .header("Authorization", "Bearer " + token)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(payload)
                    .retrieve()
                    .body(String.class);
            return "Meta Graph API response: " + resp;
        });
    }
}
