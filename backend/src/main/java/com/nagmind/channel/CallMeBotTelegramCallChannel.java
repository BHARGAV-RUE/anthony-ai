package com.nagmind.channel;

import com.nagmind.domain.RuntimeSettingsEntity;
import com.nagmind.domain.Task;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;

@Component
public class CallMeBotTelegramCallChannel implements NotificationChannel {

    private final RestClient restClient;
    private final String telegramUser;

    public CallMeBotTelegramCallChannel(
            RestClient restClient,
            @Value("${nagmind.telegram.user:}") String telegramUser
    ) {
        this.restClient = restClient;
        this.telegramUser = telegramUser;
    }

    @Override
    public String channelId() { return "TELEGRAM_CALLMEBOT"; }

    @Override
    public int escalationStep() { return 2; }

    @Override
    public boolean isConfigured() { return StringUtils.hasText(telegramUser); }

    @Override
    public boolean isEnabled(RuntimeSettingsEntity settings) { return settings.isTelegramEnabled(); }

    @Override
    public NotificationResult send(Task task, int step, RuntimeSettingsEntity settings) {
        String tts = "Urgent NagMind reminder. Step " + step + ". " + task.getTitle() + ". Please mark done.";

        if (!settings.isTelegramEnabled()) {
            return ChannelRegistry.skipped(channelId(), tts, "Telegram VoIP Call disabled in runtime settings.");
        }
        if (!isConfigured()) {
            return ChannelRegistry.mocked(channelId(),
                    "http://api.callmebot.com/start.php?user=@telegram_user&text=" + tts,
                    "Mock Mode: TELEGRAM_USER blank.");
        }

        String uri = UriComponentsBuilder.fromHttpUrl("http://api.callmebot.com/start.php")
                .queryParam("user", telegramUser)
                .queryParam("text", tts)
                .queryParam("lang", "en-US-Standard-C")
                .queryParam("rpt", "2")
                .toUriString();

        return ChannelRegistry.dispatchSafe(channelId(), "Telegram VoIP -> " + telegramUser + ": " + tts, task, () -> {
            String resp = restClient.get().uri(uri).retrieve().body(String.class);
            return "CallMeBot Telegram response: " + resp;
        });
    }
}
