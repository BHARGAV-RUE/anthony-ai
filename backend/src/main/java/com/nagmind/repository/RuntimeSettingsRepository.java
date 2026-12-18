package com.nagmind.repository;

import com.nagmind.domain.RuntimeSettingsEntity;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RuntimeSettingsRepository extends JpaRepository<RuntimeSettingsEntity, Long> {
}
