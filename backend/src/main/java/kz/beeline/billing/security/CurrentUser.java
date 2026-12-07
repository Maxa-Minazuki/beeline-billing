package kz.beeline.billing.security;

import kz.beeline.billing.exception.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

/** Қазіргі кірген абоненттің id-сі. */
public final class CurrentUser {
    private CurrentUser() { }

    public static Long id() {
        Authentication a = SecurityContextHolder.getContext().getAuthentication();
        if (a == null || !(a.getPrincipal() instanceof Long id)) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Алдымен кіріңіз");
        }
        return id;
    }
}
