package kz.beeline.billing.model;

import jakarta.persistence.*;
import java.time.Instant;

/** Абонент: жеке деректер, тариф, баланс және ағымдағы кезеңдегі пайдалану. */
@Entity
@Table(name = "subscribers", uniqueConstraints = @UniqueConstraint(name = "uk_subscriber_phone", columnNames = "phone"))
public class Subscriber {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 40)
    private String name;

    /** Нөмір әрқашан 8XXXXXXXXXX түрінде сақталады. */
    @Column(nullable = false, length = 11)
    private String phone;

    /** Құпиясөз тек BCrypt хэші түрінде сақталады. */
    @Column(nullable = false, length = 100)
    private String passwordHash;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Tariff tariff;

    /** Баланс теңгемен (бүтін сан). */
    @Column(nullable = false)
    private long balance;

    @Column(nullable = false)
    private boolean extraInternet;

    /** Ағымдағы кезеңде қолданылған GB мен минут — шот шыққанда нөлге түседі. */
    @Column(nullable = false)
    private int usedGb;

    @Column(nullable = false)
    private int usedMinutes;

    @Column(nullable = false)
    private Instant createdAt = Instant.now();

    /** Аватар түсі (#RRGGBB). */
    @Column(length = 7)
    private String avatarColor = "#FFD400";

    /** Құпиясөзді қалпына келтіру: құпия сұрақ және жауаптың BCrypt хэші. */
    @Column(length = 80)
    private String secretQuestion;

    @Column(length = 100)
    private String secretAnswerHash;

    /** Құпиясөз өзгергенде өседі — бұрынғы барлық токендер жарамсыз болады. */
    @Column(nullable = false, columnDefinition = "integer default 0")
    private int tokenVersion;

    /** Бір уақытта екі сұраныс балансты бұзбауы үшін (optimistic locking). */
    @Version
    private long version;

    protected Subscriber() { }

    public Subscriber(String name, String phone, String passwordHash, Tariff tariff) {
        this.name = name;
        this.phone = phone;
        this.passwordHash = passwordHash;
        this.tariff = tariff;
    }

    public int allowanceGb() { return tariff.getIncludedGb() + (extraInternet ? Tariff.EXTRA_INTERNET_GB : 0); }
    public int allowanceMinutes() { return tariff.getIncludedMinutes(); }

    public void credit(long amount) { balance += amount; }
    public void debit(long amount) { balance -= amount; }
    public void addUsage(int gb, int minutes) { usedGb += gb; usedMinutes += minutes; }
    public void resetUsage() { usedGb = 0; usedMinutes = 0; }

    public void changePassword(String newHash) { this.passwordHash = newHash; this.tokenVersion++; }
    public void setSecret(String question, String answerHash) { this.secretQuestion = question; this.secretAnswerHash = answerHash; }

    public Long getId() { return id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getAvatarColor() { return avatarColor == null ? "#FFD400" : avatarColor; }
    public void setAvatarColor(String avatarColor) { this.avatarColor = avatarColor; }
    public String getSecretQuestion() { return secretQuestion; }
    public String getSecretAnswerHash() { return secretAnswerHash; }
    public int getTokenVersion() { return tokenVersion; }
    public String getPhone() { return phone; }
    public String getPasswordHash() { return passwordHash; }
    public Tariff getTariff() { return tariff; }
    public void setTariff(Tariff tariff) { this.tariff = tariff; }
    public long getBalance() { return balance; }
    public boolean isExtraInternet() { return extraInternet; }
    public void setExtraInternet(boolean extraInternet) { this.extraInternet = extraInternet; }
    public int getUsedGb() { return usedGb; }
    public int getUsedMinutes() { return usedMinutes; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
