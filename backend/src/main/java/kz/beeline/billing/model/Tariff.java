package kz.beeline.billing.model;

/**
 * Тарифтер. Ай сайынғы төлем, тарифке кіретін гигабайт пен минут.
 * Лимиттен асқан әр GB — 100 ₸, әр минут — 10 ₸.
 */
public enum Tariff {
    LITE("Beeline Lite", 1_500, 5, 100, "Аз қолданатындарға"),
    STANDARD("Beeline Standard", 3_000, 10, 200, "Күнделікті таңдау"),
    PREMIUM("Beeline Premium", 5_000, 20, 500, "Шексіз дерлік");

    public static final long PRICE_PER_EXTRA_GB = 100;
    public static final long PRICE_PER_EXTRA_MIN = 10;
    /** Extra Internet қызметі: +5 GB, 1 000 ₸ / ай. */
    public static final long EXTRA_INTERNET_PRICE = 1_000;
    public static final int EXTRA_INTERNET_GB = 5;

    private final String title;
    private final long monthlyPrice;
    private final int includedGb;
    private final int includedMinutes;
    private final String note;

    Tariff(String title, long monthlyPrice, int includedGb, int includedMinutes, String note) {
        this.title = title;
        this.monthlyPrice = monthlyPrice;
        this.includedGb = includedGb;
        this.includedMinutes = includedMinutes;
        this.note = note;
    }

    public String getTitle() { return title; }
    public long getMonthlyPrice() { return monthlyPrice; }
    public int getIncludedGb() { return includedGb; }
    public int getIncludedMinutes() { return includedMinutes; }
    public String getNote() { return note; }
}
