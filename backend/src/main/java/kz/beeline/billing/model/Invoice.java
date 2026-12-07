package kz.beeline.billing.model;

import jakarta.persistence.*;
import java.time.Instant;

/** Шот: бір кезеңдегі абоненттік төлем + лимиттен асқан қолдану + қызметтер. */
@Entity
@Table(name = "invoices", indexes = @Index(name = "ix_invoice_subscriber", columnList = "subscriber_id"))
public class Invoice {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "subscriber_id")
    private Subscriber subscriber;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Tariff tariff;

    private long baseAmount;
    private int usedGb;
    private int usedMinutes;
    private int extraGb;
    private int extraMinutes;
    private long extraGbCost;
    private long extraMinutesCost;
    private long addonsAmount;
    private long total;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 8)
    private InvoiceStatus status = InvoiceStatus.UNPAID;

    @Column(nullable = false)
    private Instant createdAt = Instant.now();

    private Instant paidAt;

    protected Invoice() { }

    public Invoice(Subscriber subscriber, BillBreakdown bill) {
        this.subscriber = subscriber;
        this.tariff = subscriber.getTariff();
        this.baseAmount = bill.base();
        this.usedGb = subscriber.getUsedGb();
        this.usedMinutes = subscriber.getUsedMinutes();
        this.extraGb = bill.extraGb();
        this.extraMinutes = bill.extraMinutes();
        this.extraGbCost = bill.extraGbCost();
        this.extraMinutesCost = bill.extraMinutesCost();
        this.addonsAmount = bill.addons();
        this.total = bill.total();
    }

    /** Шот нөмірі: INV-000042. */
    public String getNumber() { return id == null ? "INV-?" : String.format("INV-%06d", id); }

    public void markPaid() { status = InvoiceStatus.PAID; paidAt = Instant.now(); }

    public Long getId() { return id; }
    public Subscriber getSubscriber() { return subscriber; }
    public Tariff getTariff() { return tariff; }
    public long getBaseAmount() { return baseAmount; }
    public int getUsedGb() { return usedGb; }
    public int getUsedMinutes() { return usedMinutes; }
    public int getExtraGb() { return extraGb; }
    public int getExtraMinutes() { return extraMinutes; }
    public long getExtraGbCost() { return extraGbCost; }
    public long getExtraMinutesCost() { return extraMinutesCost; }
    public long getAddonsAmount() { return addonsAmount; }
    public long getTotal() { return total; }
    public InvoiceStatus getStatus() { return status; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getPaidAt() { return paidAt; }
    public void setPaidAt(Instant paidAt) { this.paidAt = paidAt; }
}
