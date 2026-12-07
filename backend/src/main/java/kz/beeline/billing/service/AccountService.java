package kz.beeline.billing.service;

import kz.beeline.billing.dto.Dtos.*;
import kz.beeline.billing.exception.ApiException;
import kz.beeline.billing.model.Subscriber;
import kz.beeline.billing.repository.InvoiceRepository;
import kz.beeline.billing.repository.PaymentRepository;
import kz.beeline.billing.repository.SubscriberRepository;
import kz.beeline.billing.security.JwtService;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Аккаунт баптаулары: аты мен аватар, құпиясөз, құпия сұрақ, аккаунтты өшіру. */
@Service
@Transactional
public class AccountService {
    private final SubscriberRepository subscribers;
    private final InvoiceRepository invoices;
    private final PaymentRepository payments;
    private final PasswordEncoder encoder;
    private final JwtService jwt;
    private final BillingService billing;

    public AccountService(SubscriberRepository subscribers, InvoiceRepository invoices, PaymentRepository payments,
                          PasswordEncoder encoder, JwtService jwt, BillingService billing) {
        this.subscribers = subscribers;
        this.invoices = invoices;
        this.payments = payments;
        this.encoder = encoder;
        this.jwt = jwt;
        this.billing = billing;
    }

    private void checkPassword(Subscriber s, String password) {
        if (!encoder.matches(password, s.getPasswordHash())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "BAD_PASSWORD", "Құпиясөз қате");
        }
    }

    public MeDto updateProfile(Long id, ProfileRequest r) {
        Subscriber s = billing.load(id);
        s.setName(r.name().trim().replaceAll("\\s+", " "));
        if (r.avatarColor() != null) s.setAvatarColor(r.avatarColor().toUpperCase());
        return billing.me(s);
    }

    /** Құпиясөзді ауыстыру → жаңа токен (ескі құрылғылардағы кіру жабылады). */
    public AuthResponse changePassword(Long id, PasswordRequest r) {
        Subscriber s = billing.load(id);
        checkPassword(s, r.oldPassword());
        if (encoder.matches(r.newPassword(), s.getPasswordHash())) {
            throw ApiException.badRequest("SAME_PASSWORD", "Жаңа құпиясөз ескісімен бірдей");
        }
        s.changePassword(encoder.encode(r.newPassword()));
        return new AuthResponse(jwt.issue(s.getId(), s.getTokenVersion()), billing.me(s));
    }

    public MeDto setSecret(Long id, SecretRequest r) {
        Subscriber s = billing.load(id);
        checkPassword(s, r.password());
        s.setSecret(r.question().trim(), encoder.encode(AuthService.normalizeAnswer(r.answer())));
        return billing.me(s);
    }

    /** Аккаунтты толық өшіру: шоттар, төлемдер және абоненттің өзі. */
    public void delete(Long id, DeleteRequest r) {
        Subscriber s = billing.load(id);
        checkPassword(s, r.password());
        payments.deleteBySubscriberId(id);
        invoices.deleteBySubscriberId(id);
        subscribers.delete(s);
    }
}
