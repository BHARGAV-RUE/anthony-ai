package com.nagmind.channel;

import com.nagmind.domain.RuntimeSettingsEntity;
import com.nagmind.domain.Task;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;

@Component
public class CallMeBotWhatsAppChannel implements NotificationChannel {

    private final RestClient restClient;
    private final String apiKey;
    private final String myPhone;

    public CallMeBotWhatsAppChannel(
            RestClient restClient,
            @Value("${nagmind.whatsapp.callmebot-key:}") String apiKey,
            @Value("${nagmind.user.phone:}") String myPhone
    ) {
        this.restClient = restClient;
        this.apiKey = apiKey;
        this.myPhone = myPhone;
    }

    @Override
    public String channelId() { return "WHATSAPP_CALLMEBOT"; }

    @Override
    public int escalationStep() { return 1; }

    @Override
    public boolean isConfigured() {
        return StringUtils.hasText(apiKey) && StringUtils.hasText(myPhone);
    }

    @Override
    public boolean isEnabled(RuntimeSettingsEntity settings) {
        return settings.isWhatsappEnabled() && "callmebot".equalsIgnoreCase(settings.getWhatsappProvider());
    }

    @Override
    public NotificationResult send(Task task, int step, RuntimeSettingsEntity settings) {
        String msg = "[NagMind Step " + step + " | " + task.getPriority() + "] " + task.getTitle();

        if (!settings.isWhatsappEnabled() || "disabled".equalsIgnoreCase(settings.getWhatsappProvider())) {
            return ChannelRegistry.skipped(channelId(), msg, "WhatsApp channel disabled in runtime settings.");
        }
        if (!isConfigured()) {
            return ChannelRegistry.mocked(channelId(), "CallMeBot WA -> " + myPhone + ": " + msg,
                    "Mock Mode: CALLMEBOT_WA_API_KEY or MY_PHONE_NUMBER blank.");
        }

        String uri = UriComponentsBuilder.fromHttpUrl("https://api.callmebot.com/whatsapp.php")
                .queryParam("phone", myPhone)
                .queryParam("text", msg)
                .queryParam("apikey", apiKey)
                .toUriString();

        return ChannelRegistry.dispatchSafe(channelId(), msg, task, () -> {
            String resp = restClient.get().uri(uri).retrieve().body(String.class);
            return "CallMeBot WA response: " + resp;
        });
    }
}
