package kz.beeline.billing;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class DatabaseUrlTest {
    @AfterEach
    void clear() {
        System.clearProperty("spring.datasource.url");
        System.clearProperty("spring.datasource.username");
        System.clearProperty("spring.datasource.password");
    }

    @Test
    void renderStyleUrl_isSplitIntoJdbcParts() {
        BillingApplication.applyDatabaseUrl("postgres://billing:p%40ss:w0rd@dpg-abc.oregon-postgres.render.com:5432/billing?sslmode=require");
        assertThat(System.getProperty("spring.datasource.url"))
                .isEqualTo("jdbc:postgresql://dpg-abc.oregon-postgres.render.com:5432/billing?sslmode=require");
        assertThat(System.getProperty("spring.datasource.username")).isEqualTo("billing");
        assertThat(System.getProperty("spring.datasource.password")).isEqualTo("p@ss:w0rd");
    }

    @Test
    void missingOrForeignUrl_changesNothing() {
        BillingApplication.applyDatabaseUrl(null);
        BillingApplication.applyDatabaseUrl("mysql://x@y/z");
        assertThat(System.getProperty("spring.datasource.url")).isNull();
    }
}
