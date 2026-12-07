package kz.beeline.billing.model;

/** Баланс қозғалысының түрі. */
public enum PaymentType {
    /** Тіркелгенде берілетін сәлемдесу бонусы. */
    BONUS,
    /** Балансты толтыру. */
    TOPUP,
    /** Шот бойынша төлем (баланстан шегеріледі). */
    INVOICE
}
