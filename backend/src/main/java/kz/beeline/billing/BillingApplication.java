package kz.beeline.billing;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.security.servlet.UserDetailsServiceAutoConfiguration;

import java.net.URI;

/** Beeline Billing: абоненттер, тарифтер, шоттар және төлемдер. */
@SpringBootApplication(exclude = UserDetailsServiceAutoConfiguration.class)
public class BillingApplication {
    public static void main(String[] args) {
        applyDatabaseUrl(System.getenv("DATABASE_URL"));
        SpringApplication.run(BillingApplication.class, args);
    }

    /**
     * Render/Heroku сияқты хостингтер базаны бір жолмен береді: postgres://user:pass@host:5432/db.
     * Spring-ке JDBC форматы керек, сондықтан бөліп береміз (SPRING_DATASOURCE_URL берілсе — тиіспейміз).
     */
    static void applyDatabaseUrl(String raw) {
        if (raw == null || raw.isBlank() || System.getenv("SPRING_DATASOURCE_URL") != null) return;
        URI u = URI.create(raw.trim());
        if (!"postgres".equals(u.getScheme()) && !"postgresql".equals(u.getScheme())) return;
        String port = u.getPort() > 0 ? ":" + u.getPort() : "";
        String query = u.getRawQuery() == null ? "" : "?" + u.getRawQuery();
        System.setProperty("spring.datasource.url", "jdbc:postgresql://" + u.getHost() + port + u.getRawPath() + query);
        String info = u.getUserInfo();
        if (info != null) {
            int i = info.indexOf(':');
            System.setProperty("spring.datasource.username", i < 0 ? info : info.substring(0, i));
            if (i >= 0) System.setProperty("spring.datasource.password", info.substring(i + 1));
        }
    }
}
