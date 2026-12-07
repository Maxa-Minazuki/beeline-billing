package kz.beeline.billing.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.Optional;

/** JWT токендерін жасайды және тексереді (HS256). */
@Service
public class JwtService {
    private static final Logger log = LoggerFactory.getLogger(JwtService.class);

    private final SecretKey key;
    private final Duration ttl;

    public JwtService(@Value("${billing.jwt.secret:}") String secret,
                      @Value("${billing.jwt.ttl-hours:168}") long ttlHours) {
        byte[] material;
        if (secret == null || secret.isBlank()) {
            // кілт берілмесе — әр іске қосқанда жаңа кездейсоқ кілт (тек әзірлеу үшін)
            material = new byte[32];
            new SecureRandom().nextBytes(material);
            log.warn("billing.jwt.secret берілмеген — уақытша кездейсоқ кілт қолданылады. Хостингте BILLING_JWT_SECRET орнатыңыз.");
        } else {
            material = sha256(secret);
        }
        this.key = Keys.hmacShaKeyFor(material);
        this.ttl = Duration.ofHours(ttlHours);
    }

    /** Токен ішіндегі деректер: абонент id және токен нұсқасы. */
    public record TokenData(Long subscriberId, int version) { }

    public String issue(Long subscriberId, int tokenVersion) {
        Instant now = Instant.now();
        return Jwts.builder()
                .subject(String.valueOf(subscriberId))
                .claim("tv", tokenVersion)
                .issuer("beeline-billing")
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plus(ttl)))
                .signWith(key)
                .compact();
    }

    /** Токен дұрыс болса — оның деректері, әйтпесе бос. */
    public Optional<TokenData> verify(String token) {
        try {
            Claims c = Jwts.parser().verifyWith(key).requireIssuer("beeline-billing").build()
                    .parseSignedClaims(token).getPayload();
            Integer tv = c.get("tv", Integer.class);
            return Optional.of(new TokenData(Long.parseLong(c.getSubject()), tv == null ? 0 : tv));
        } catch (JwtException | IllegalArgumentException e) {
            return Optional.empty();
        }
    }

    private static byte[] sha256(String s) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
