package kz.beeline.billing.config;

import kz.beeline.billing.model.*;
import kz.beeline.billing.repository.InvoiceRepository;
import kz.beeline.billing.repository.PaymentRepository;
import kz.beeline.billing.repository.SubscriberRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;

/**
 * Бірінші іске қосқанда Аяжанның демо-аккаунтын жасайды:
 * Premium тариф, Extra Internet, баланс және бірнеше айлық тарих.
 */
@Component
public class DataSeeder implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(DataSeeder.class);

    private final SubscriberRepository subscribers;
    private final InvoiceRepository invoices;
    private final PaymentRepository payments;
    private final PasswordEncoder encoder;
    private final boolean enabled;
    private final String phone;
    private final String password;

    public DataSeeder(SubscriberRepository subscribers, InvoiceRepository invoices, PaymentRepository payments,
                      PasswordEncoder encoder,
                      @Value("${billing.seed.enabled:true}") boolean enabled,
                      @Value("${billing.seed.phone:87001234567}") String phone,
                      @Value("${billing.seed.password:Ayazhan2026}") String password) {
        this.subscribers = subscribers;
        this.invoices = invoices;
        this.payments = payments;
        this.encoder = encoder;
        this.enabled = enabled;
        this.phone = phone;
        this.password = password;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (!enabled || subscribers.existsByPhone(phone)) return;
        Instant now = Instant.now();

        Subscriber a = new Subscriber("Аяжан", phone, encoder.encode(password), Tariff.STANDARD);
        a.setSecret("Сүйікті түсіңіз?", encoder.encode("сары"));
        a.setCreatedAt(now.minus(75, ChronoUnit.DAYS));
        subscribers.save(a);

        pay(a, PaymentType.BONUS, 2_000, "Сәлемдесу бонусы", now.minus(75, ChronoUnit.DAYS));
        pay(a, PaymentType.TOPUP, 5_000, "Балансты толтыру", now.minus(74, ChronoUnit.DAYS));

        // 1-ай: Standard, сәл асып кетті
        a.addUsage(12, 180);
        bill(a, now.minus(45, ChronoUnit.DAYS));

        // Premium-ға ауысты, Extra Internet қосты
        a.setTariff(Tariff.PREMIUM);
        a.setExtraInternet(true);
        pay(a, PaymentType.TOPUP, 10_000, "Балансты толтыру", now.minus(40, ChronoUnit.DAYS));

        // 2-ай: Premium
        a.addUsage(23, 430);
        bill(a, now.minus(15, ChronoUnit.DAYS));

        pay(a, PaymentType.TOPUP, 8_000, "Балансты толтыру", now.minus(6, ChronoUnit.DAYS));

        // ағымдағы кезең
        a.addUsage(14, 320);
        log.info("Демо-аккаунт жасалды: {} / {}", phone, password);
    }

    private void pay(Subscriber s, PaymentType type, long amount, String text, Instant at) {
        s.credit(amount);
        Payment p = new Payment(s, type, amount, text);
        p.setCreatedAt(at);
        payments.save(p);
    }

    private void bill(Subscriber s, Instant at) {
        Invoice inv = new Invoice(s, BillBreakdown.of(s));
        inv.setCreatedAt(at);
        invoices.save(inv);
        s.resetUsage();
        s.debit(inv.getTotal());
        inv.markPaid();
        inv.setPaidAt(at.plus(1, ChronoUnit.HOURS));
        Payment p = new Payment(s, PaymentType.INVOICE, -inv.getTotal(), "Шот " + inv.getNumber());
        p.setCreatedAt(at.plus(1, ChronoUnit.HOURS));
        payments.save(p);
    }
}
