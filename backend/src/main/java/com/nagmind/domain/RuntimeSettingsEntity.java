package com.nagmind.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "runtime_settings")
public class RuntimeSettingsEntity {

    @Id
    private Long id = 1L;

    @Column(nullable = false, length = 32)
    private String whatsappProvider = "mock";

    @Column(nullable = false)
    private boolean whatsappEnabled = true;

    @Column(nullable = false)
    private boolean telegramEnabled = true;

    @Column(nullable = false)
    private boolean ntfyEnabled = true;

    @Column(nullable = false)
    private int step1DelayMinutes = 0;

    @Column(nullable = false)
    private int step2DelayMinutes = 10;

    @Column(nullable = false)
    private int step3DelayMinutes = 20;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getWhatsappProvider() { return whatsappProvider; }
    public void setWhatsappProvider(String whatsappProvider) { this.whatsappProvider = whatsappProvider; }

    public boolean isWhatsappEnabled() { return whatsappEnabled; }
    public void setWhatsappEnabled(boolean whatsappEnabled) { this.whatsappEnabled = whatsappEnabled; }

    public boolean isTelegramEnabled() { return telegramEnabled; }
    public void setTelegramEnabled(boolean telegramEnabled) { this.telegramEnabled = telegramEnabled; }

    public boolean isNtfyEnabled() { return ntfyEnabled; }
    public void setNtfyEnabled(boolean ntfyEnabled) { this.ntfyEnabled = ntfyEnabled; }

    public int getStep1DelayMinutes() { return step1DelayMinutes; }
    public void setStep1DelayMinutes(int step1DelayMinutes) { this.step1DelayMinutes = step1DelayMinutes; }

    public int getStep2DelayMinutes() { return step2DelayMinutes; }
    public void setStep2DelayMinutes(int step2DelayMinutes) { this.step2DelayMinutes = step2DelayMinutes; }

    public int getStep3DelayMinutes() { return step3DelayMinutes; }
    public void setStep3DelayMinutes(int step3DelayMinutes) { this.step3DelayMinutes = step3DelayMinutes; }
}
