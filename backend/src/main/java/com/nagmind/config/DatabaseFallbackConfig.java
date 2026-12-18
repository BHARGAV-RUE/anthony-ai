package com.nagmind.config;

import com.zaxxer.hikari.HikariDataSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.util.StringUtils;

import javax.sql.DataSource;

/**
 * Configures PostgreSQL via Supabase Session Pooler (port 5432, IPv4-compatible)
 * when SUPABASE_DB_URL is provided, or gracefully falls back to H2 in-memory storage
 * so the application boots cleanly with zero external credentials.
 */
@Configuration
public class DatabaseFallbackConfig {

    private static final Logger log = LoggerFactory.getLogger(DatabaseFallbackConfig.class);

    @Bean
    public DataSource dataSource(@Value("${nagmind.supabase.db-url:}") String supabaseDbUrl) {
        HikariDataSource ds = new HikariDataSource();
        ds.setMaximumPoolSize(5);
        ds.setMinimumIdle(1);

        if (StringUtils.hasText(supabaseDbUrl)) {
            log.info("Database mode: Supabase PostgreSQL Session Pooler (port 5432)");
            ds.setJdbcUrl(supabaseDbUrl.trim());
            ds.setDriverClassName("org.postgresql.Driver");
        } else {
            log.warn("SUPABASE_DB_URL is blank — falling back to H2 in-memory database for local testing.");
            ds.setJdbcUrl("jdbc:h2:mem:nagmind;DB_CLOSE_DELAY=-1;MODE=PostgreSQL");
            ds.setDriverClassName("org.h2.Driver");
            ds.setUsername("sa");
            ds.setPassword("");
        }
        return ds;
    }
}
