package kz.beeline.billing.exception;

import org.springframework.http.HttpStatus;

/** Балансқа шотты төлеуге ақша жетпейді. */
public class InsufficientFundsException extends ApiException {
    private final long missing;

    public InsufficientFundsException(long missing) {
        super(HttpStatus.PAYMENT_REQUIRED, "INSUFFICIENT_FUNDS",
                "Қаражат жетпейді: тағы " + String.format("%,d", missing).replace(',', ' ') + " ₸ керек");
        this.missing = missing;
    }

    public long getMissing() { return missing; }
}
