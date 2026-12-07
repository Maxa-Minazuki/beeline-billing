package kz.beeline.billing.service;

import kz.beeline.billing.dto.Dtos.*;
import kz.beeline.billing.exception.ApiException;
import kz.beeline.billing.exception.InsufficientFundsException;
import kz.beeline.billing.model.*;
import kz.beeline.billing.repository.InvoiceRepository;
import kz.beeline.billing.repository.PaymentRepository;
import kz.beeline.billing.repository.SubscriberRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;

/** Биллинг логикасы: баланс, тариф, қызметтер, пайдалану, шоттар және төлемдер. */
@Service
@Transactional
public class BillingService {
    private static final int MAX_USAGE = 9_999;

    private final SubscriberRepository subscribers;
    private final InvoiceRepository invoices;
    private final PaymentRepository payments;

    public BillingService(SubscriberRepository subscribers, InvoiceRepository invoices, PaymentRepository payments) {
        this.subscribers = subscribers;
        this.invoices = invoices;
        this.payments = payments;
    }

    Subscriber load(Long id) {
        return subscribers.findById(id).orElseThrow(() -> ApiException.notFound("NOT_FOUND", "Абонент табылмады"));
    }

    @Transactional(readOnly = true)
    public MeDto me(Long id) { return me(load(id)); }

    MeDto me(Subscriber s) {
        String unpaid = s.getId() == null ? null
                : invoices.findFirstBySubscriberIdAndStatus(s.getId(), InvoiceStatus.UNPAID).map(Invoice::getNumber).orElse(null);
        return MeDto.of(s, unpaid);
    }

    /** Балансты толтыру. */
    public MeDto topUp(Long id, long amount) {
        Subscriber s = load(id);
        s.credit(amount);
        payments.save(new Payment(s, PaymentType.TOPUP, amount, "Балансты толтыру"));
        return me(s);
    }

    /** Тарифті ауыстыру — келесі шоттан бастап жаңа тариф бойынша есептеледі. */
    public MeDto changeTariff(Long id, Tariff tariff) {
        Subscriber s = load(id);
        if (s.getTariff() == tariff) throw ApiException.badRequest("SAME_TARIFF", "Бұл тариф қазір қосулы");
        s.setTariff(tariff);
        return me(s);
    }

    /** Extra Internet қызметін қосу/өшіру. */
    public MeDto setExtraInternet(Long id, boolean enabled) {
        Subscriber s = load(id);
        s.setExtraInternet(enabled);
        return me(s);
    }

    /** Пайдалануды тіркеу (сайтта — «симуляция» батырмалары). */
    public MeDto addUsage(Long id, int gb, int minutes) {
        Subscriber s = load(id);
        if (gb == 0 && minutes == 0) throw ApiException.badRequest("EMPTY_USAGE", "GB немесе минут көрсетіңіз");
        if (s.getUsedGb() + gb > MAX_USAGE || s.getUsedMinutes() + minutes > MAX_USAGE) {
            throw ApiException.badRequest("USAGE_LIMIT", "Бір кезеңге тым көп пайдалану");
        }
        s.addUsage(gb, minutes);
        return me(s);
    }

    /** Ағымдағы кезеңге шот шығарады. Төленбеген шот болса — жаңасын шығармаймыз. */
    public InvoiceResult createInvoice(Long id) {
        Subscriber s = load(id);
        invoices.findFirstBySubscriberIdAndStatus(id, InvoiceStatus.UNPAID).ifPresent(i -> {
            throw ApiException.conflict("UNPAID_EXISTS", "Алдымен төленбеген шотты төлеңіз: " + i.getNumber());
        });
        Invoice inv = invoices.save(new Invoice(s, BillBreakdown.of(s)));
        s.resetUsage();                                   // жаңа кезең басталды
        return new InvoiceResult(InvoiceDto.of(inv), me(s));
    }

    /** Шотты баланстан төлеу. Ақша жетпесе — InsufficientFundsException, шот UNPAID күйінде қалады. */
    public InvoiceResult pay(Long id, Long invoiceId) {
        Subscriber s = load(id);
        Invoice inv = invoices.findByIdAndSubscriberId(invoiceId, id)
                .orElseThrow(() -> ApiException.notFound("INVOICE_NOT_FOUND", "Шот табылмады"));
        if (inv.getStatus() == InvoiceStatus.PAID) throw ApiException.conflict("ALREADY_PAID", "Бұл шот бұрын төленген");
        if (s.getBalance() < inv.getTotal()) throw new InsufficientFundsException(inv.getTotal() - s.getBalance());
        s.debit(inv.getTotal());
        inv.markPaid();
        payments.save(new Payment(s, PaymentType.INVOICE, -inv.getTotal(), "Шот " + inv.getNumber()));
        return new InvoiceResult(InvoiceDto.of(inv), me(s));
    }

    @Transactional(readOnly = true)
    public List<InvoiceDto> invoices(Long id) {
        return invoices.findBySubscriberIdOrderByCreatedAtDescIdDesc(id).stream().map(InvoiceDto::of).toList();
    }

    @Transactional(readOnly = true)
    public List<PaymentDto> payments(Long id) {
        return payments.findBySubscriberIdOrderByCreatedAtDescIdDesc(id).stream().map(PaymentDto::of).toList();
    }

    private static final DateTimeFormatter CSV_DATE = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm").withZone(ZoneId.of("Asia/Almaty"));

    /** Шоттар тарихы CSV түрінде (Excel кириллицаны дұрыс ашуы үшін басында BOM). */
    @Transactional(readOnly = true)
    public String invoicesCsv(Long id) {
        StringBuilder sb = new StringBuilder("\uFEFFnumber;date;tariff;base;extra_gb;extra_gb_cost;extra_min;extra_min_cost;addons;total;status\n");
        for (Invoice i : invoices.findBySubscriberIdOrderByCreatedAtDescIdDesc(id)) {
            sb.append(i.getNumber()).append(';').append(CSV_DATE.format(i.getCreatedAt())).append(';')
              .append(i.getTariff().getTitle()).append(';').append(i.getBaseAmount()).append(';')
              .append(i.getExtraGb()).append(';').append(i.getExtraGbCost()).append(';')
              .append(i.getExtraMinutes()).append(';').append(i.getExtraMinutesCost()).append(';')
              .append(i.getAddonsAmount()).append(';').append(i.getTotal()).append(';').append(i.getStatus()).append('\n');
        }
        return sb.toString();
    }
}
