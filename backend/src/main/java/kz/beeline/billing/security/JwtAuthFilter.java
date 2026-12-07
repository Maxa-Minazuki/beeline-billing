package kz.beeline.billing.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import kz.beeline.billing.repository.SubscriberRepository;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

/** "Authorization: Bearer <токен>" тақырыбын оқып, абонентті анықтайды. */
@Component
public class JwtAuthFilter extends OncePerRequestFilter {
    private final JwtService jwt;
    private final SubscriberRepository subscribers;

    public JwtAuthFilter(JwtService jwt, SubscriberRepository subscribers) {
        this.jwt = jwt;
        this.subscribers = subscribers;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        String header = req.getHeader("Authorization");
        if (header != null && header.startsWith("Bearer ")) {
            // өшірілген аккаунттың немесе құпиясөзі ауысқан аккаунттың ескі токені жарамсыз
            jwt.verify(header.substring(7).trim())
                    .filter(t -> subscribers.findById(t.subscriberId()).map(s -> s.getTokenVersion() == t.version()).orElse(false))
                    .ifPresent(t -> SecurityContextHolder.getContext().setAuthentication(
                            new UsernamePasswordAuthenticationToken(t.subscriberId(), null, AuthorityUtils.createAuthorityList("ROLE_SUBSCRIBER"))));
        }
        chain.doFilter(req, res);
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest req) {
        return !req.getRequestURI().startsWith("/api/");
    }
}
