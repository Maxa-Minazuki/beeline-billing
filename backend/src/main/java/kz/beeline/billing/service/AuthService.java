package kz.beeline.billing.service;

import kz.beeline.billing.dto.Dtos.*;
import kz.beeline.billing.exception.ApiException;
import kz.beeline.billing.model.*;
import kz.beeline.billing.repository.PaymentRepository;
import kz.beeline.billing.repository.SubscriberRepository;
import kz.beeline.billing.security.JwtService;
import kz.beeline.billing.security.LoginAttemptService;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Тіркелу және кіру. */
@Service
public class AuthService {
    /** Жаңа абонентке сәлемдесу бонусы. */
    public static final long WELCOME_BONUS = 2_000;

    private final SubscriberRepository subscribers;
    private final PaymentRepository payments;
    private final PasswordEncoder encoder;
    private final JwtService jwt;
    private final LoginAttemptService attempts;
    private final BillingService billing;
    /** Жоқ нөмірге де хэш тексеріледі — жауап уақыты бойынша нөмірдің бар-жоғын білу мүмкін болмасын. */
    private final String dummyHash;

    public AuthService(SubscriberRepository subscribers, PaymentRepository payments, PasswordEncoder encoder,
                       JwtService jwt, LoginAttemptService attempts, BillingService billing) {
        this.subscribers = subscribers;
        this.payments = payments;
        this.encoder = encoder;
        this.jwt = jwt;
        this.attempts = attempts;
        this.billing = billing;
        this.dummyHash = encoder.encode("dummy-password-1");
    }

    @Transactional
    public AuthResponse register(RegisterRequest r) {
        String phone = PhoneNumbers.normalize(r.phone());
        if (subscribers.existsByPhone(phone)) {
            throw ApiException.conflict("PHONE_TAKEN", "Бұл нөмір бұрын тіркелген — кіріп көріңіз");
        }
        String name = r.name().trim().replaceAll("\\s+", " ");
        Subscriber s = new Subscriber(name, phone, encoder.encode(r.password()), r.tariff() == null ? Tariff.STANDARD : r.tariff());
        if (r.secretQuestion() != null && !r.secretQuestion().isBlank() && r.secretAnswer() != null && !r.secretAnswer().isBlank()) {
            s.setSecret(r.secretQuestion().trim(), encoder.encode(normalizeAnswer(r.secretAnswer())));
        }
        s.credit(WELCOME_BONUS);
        subscribers.save(s);
        payments.save(new Payment(s, PaymentType.BONUS, WELCOME_BONUS, "Сәлемдесу бонусы"));
        return new AuthResponse(jwt.issue(s.getId(), s.getTokenVersion()), billing.me(s));
    }

    @Transactional(readOnly = true)
    public AuthResponse login(LoginRequest r) {
        String phone = PhoneNumbers.normalize(r.phone());
        if (attempts.isLocked(phone)) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "LOCKED", "Тым көп сәтсіз әрекет. 1 минуттан кейін қайталаңыз");
        }
        Subscriber s = subscribers.findByPhone(phone).orElse(null);
        boolean ok = encoder.matches(r.password(), s == null ? dummyHash : s.getPasswordHash());
        if (s == null || !ok) {
            attempts.failed(phone);
            throw new ApiException(HttpStatus.UNAUTHORIZED, "BAD_CREDENTIALS", "Нөмір немесе құпиясөз қате");
        }
        attempts.succeeded(phone);
        return new AuthResponse(jwt.issue(s.getId(), s.getTokenVersion()), billing.me(s));
    }

    /** Жауапты салыстыру үшін бір түрге келтіреміз: бос орындар мен регистр есепке алынбайды. */
    public static String normalizeAnswer(String a) {
        return a == null ? "" : a.trim().replaceAll("\\s+", " ").toLowerCase(java.util.Locale.ROOT);
    }

    /** Құпиясөзді қалпына келтіру: 1-қадам — нөмір бойынша құпия сұрақ. */
    @Transactional(readOnly = true)
    public QuestionResponse question(String rawPhone) {
        String phone = PhoneNumbers.normalize(rawPhone);
        Subscriber s = subscribers.findByPhone(phone).orElse(null);
        if (s == null || s.getSecretQuestion() == null) {
            throw ApiException.notFound("NO_SECRET", "Бұл нөмірге құпия сұрақ орнатылмаған");
        }
        return new QuestionResponse(s.getSecretQuestion());
    }

    /** 2-қадам — жауап дұрыс болса, жаңа құпиясөз; ескі токендер жарамсыз болады. */
    @Transactional
    public AuthResponse reset(ResetRequest r) {
        String phone = PhoneNumbers.normalize(r.phone());
        String key = "reset:" + phone;
        if (attempts.isLocked(key)) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "LOCKED", "Тым көп сәтсіз әрекет. 1 минуттан кейін қайталаңыз");
        }
        Subscriber s = subscribers.findByPhone(phone).orElse(null);
        boolean ok = s != null && s.getSecretAnswerHash() != null
                && encoder.matches(normalizeAnswer(r.answer()), s.getSecretAnswerHash());
        if (!ok) {
            attempts.failed(key);
            throw new ApiException(HttpStatus.UNAUTHORIZED, "BAD_ANSWER", "Жауап қате");
        }
        attempts.succeeded(key);
        s.changePassword(encoder.encode(r.newPassword()));
        return new AuthResponse(jwt.issue(s.getId(), s.getTokenVersion()), billing.me(s));
    }
}
