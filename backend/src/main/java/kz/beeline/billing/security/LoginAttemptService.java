package kz.beeline.billing.security;

import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** Құпиясөзді таңдап табуға қарсы: 5 қате әрекеттен кейін нөмір 1 минутқа бұғатталады. */
@Service
public class LoginAttemptService {
    static final int MAX_FAILURES = 5;
    static final Duration LOCK = Duration.ofMinutes(1);

    private record Entry(int failures, Instant lockedUntil) { }
    private final Map<String, Entry> attempts = new ConcurrentHashMap<>();

    public boolean isLocked(String key) {
        Entry e = attempts.get(key);
        return e != null && e.lockedUntil() != null && Instant.now().isBefore(e.lockedUntil());
    }

    public void failed(String key) {
        attempts.compute(key, (k, e) -> {
            int n = (e == null || (e.lockedUntil() != null && Instant.now().isAfter(e.lockedUntil()))) ? 1 : e.failures() + 1;
            return new Entry(n, n >= MAX_FAILURES ? Instant.now().plus(LOCK) : null);
        });
    }

    public void succeeded(String key) { attempts.remove(key); }
}
