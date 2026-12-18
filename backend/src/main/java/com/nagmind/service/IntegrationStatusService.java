package com.nagmind.service;

import com.nagmind.ai.GeminiAiTaskParser;
import com.nagmind.channel.ChannelRegistry;
import com.nagmind.channel.NotificationChannel;
import com.nagmind.channel.NotificationResult;
import com.nagmind.domain.EscalationLog;
import com.nagmind.domain.RuntimeSettingsEntity;
import com.nagmind.domain.Task;
import com.nagmind.repository.EscalationLogRepository;
import com.nagmind.repository.RuntimeSettingsRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

@Service
public class IntegrationStatusService {

    private final RuntimeSettingsRepository settingsRepo;
    private final EscalationLogRepository logRepo;
    private final ChannelRegistry channelRegistry;
    private final GeminiAiTaskParser geminiParser;
    private final String defaultWaProvider;
    private final String supabaseDbUrl;

    public IntegrationStatusService(
            RuntimeSettingsRepository settingsRepo,
            EscalationLogRepository logRepo,
            ChannelRegistry channelRegistry,
            GeminiAiTaskParser geminiParser,
            @Value("${nagmind.whatsapp.provider:mock}") String defaultWaProvider,
            @Value("${nagmind.supabase.db-url:}") String supabaseDbUrl
    ) {
        this.settingsRepo = settingsRepo;
        this.logRepo = logRepo;
        this.channelRegistry = channelRegistry;
        this.geminiParser = geminiParser;
        this.defaultWaProvider = defaultWaProvider;
        this.supabaseDbUrl = supabaseDbUrl;
    }

    public RuntimeSettingsEntity getSettings() {
        return settingsRepo.findById(1L).orElseGet(() -> {
            RuntimeSettingsEntity s = new RuntimeSettingsEntity();
            s.setWhatsappProvider(defaultWaProvider);
            s.setWhatsappEnabled(!"disabled".equalsIgnoreCase(defaultWaProvider));
            return settingsRepo.save(s);
        });
    }

    @Transactional
    public RuntimeSettingsEntity updateSettings(RuntimeSettingsEntity incoming) {
        RuntimeSettingsEntity s = getSettings();
        s.setWhatsappProvider(incoming.getWhatsappProvider());
        s.setWhatsappEnabled(incoming.isWhatsappEnabled());
        s.setTelegramEnabled(incoming.isTelegramEnabled());
        s.setNtfyEnabled(incoming.isNtfyEnabled());
        s.setStep1DelayMinutes(Math.max(0, incoming.getStep1DelayMinutes()));
        s.setStep2DelayMinutes(Math.max(1, incoming.getStep2DelayMinutes()));
        s.setStep3DelayMinutes(Math.max(1, incoming.getStep3DelayMinutes()));
        return settingsRepo.save(s);
    }

    @Transactional
    public EscalationLog sendTestPing(String channelId) {
        RuntimeSettingsEntity s = getSettings();
        NotificationChannel ch = channelRegistry.findById(channelId);
        if (ch == null) {
            throw new IllegalArgumentException("Unknown channel: " + channelId);
        }
        Task dummy = new Task();
        dummy.setTitle("NagMind Channel Test Ping");
        dummy.setDueTime(OffsetDateTime.now(Task.KOLKATA));

        NotificationResult res = ch.send(dummy, ch.escalationStep(), s);
        EscalationLog log = new EscalationLog();
        log.setTaskTitle("Channel Test Ping");
        log.setStepNumber(ch.escalationStep());
        log.setChannel(res.channel());
        log.setStatus(res.status());
        log.setPayloadSummary(res.payloadSummary());
        log.setResponseDetail(res.responseDetail());
        return logRepo.save(log);
    }

    public List<Map<String, Object>> buildStatusCards() {
        RuntimeSettingsEntity s = getSettings();
        NotificationChannel meta = channelRegistry.findById("WHATSAPP_META");
        NotificationChannel cmbWa = channelRegistry.findById("WHATSAPP_CALLMEBOT");
        NotificationChannel tg = channelRegistry.findById("TELEGRAM_CALLMEBOT");
        NotificationChannel ntfy = channelRegistry.findById("NTFY");

        return List.of(
                Map.of("id", "gemini", "name", "Google Gemini AI", "health", geminiParser.isConfigured() ? "CONNECTED" : "MOCK_MODE"),
                Map.of("id", "supabase", "name", "Supabase PostgreSQL", "health", StringUtils.hasText(supabaseDbUrl) ? "CONNECTED" : "MOCK_MODE"),
                Map.of("id", "whatsapp_meta", "name", "WhatsApp Cloud API (Meta)", "health", !s.isWhatsappEnabled() ? "DISABLED" : (meta.isEnabled(s) && meta.isConfigured() ? "CONNECTED" : "MOCK_MODE")),
                Map.of("id", "whatsapp_callmebot", "name", "WhatsApp (CallMeBot)", "health", !s.isWhatsappEnabled() ? "DISABLED" : (cmbWa.isEnabled(s) && cmbWa.isConfigured() ? "CONNECTED" : "MOCK_MODE")),
                Map.of("id", "telegram", "name", "Telegram VoIP (CallMeBot)", "health", !s.isTelegramEnabled() ? "DISABLED" : (tg.isConfigured() ? "CONNECTED" : "MOCK_MODE")),
                Map.of("id", "ntfy", "name", "ntfy.sh + MacroDroid", "health", !s.isNtfyEnabled() ? "DISABLED" : (ntfy.isConfigured() ? "CONNECTED" : "MOCK_MODE"))
        );
    }
}
