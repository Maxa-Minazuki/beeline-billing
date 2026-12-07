package kz.beeline.billing.model;

import jakarta.persistence.*;
import java.time.Instant;

/** Баланс қозғалысы: толтыру, бонус немесе шот төлемі. */
@Entity
@Table(name = "payments", indexes = @Index(name = "ix_payment_subscriber", columnList = "subscriber_id"))
public class Payment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "subscriber_id")
    private Subscriber subscriber;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 8)
    private PaymentType type;

    /** Оң сан — балансқа түсті, теріс — баланстан шықты. */
    private long amount;

    private long balanceAfter;

    @Column(length = 80)
    private String description;

    @Column(nullable = false)
    private Instant createdAt = Instant.now();

    protected Payment() { }

    public Payment(Subscriber subscriber, PaymentType type, long amount, String description) {
        this.subscriber = subscriber;
        this.type = type;
        this.amount = amount;
        this.balanceAfter = subscriber.getBalance();
        this.description = description;
    }

    public Long getId() { return id; }
    public PaymentType getType() { return type; }
    public long getAmount() { return amount; }
    public long getBalanceAfter() { return balanceAfter; }
    public String getDescription() { return description; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
