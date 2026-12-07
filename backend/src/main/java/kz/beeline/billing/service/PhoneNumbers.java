package kz.beeline.billing.service;

import kz.beeline.billing.exception.ApiException;

/** Нөмірді бір түрге келтіреді: "+7 (700) 123-45-67" → "87001234567". */
public final class PhoneNumbers {
    private PhoneNumbers() { }

    public static String normalize(String raw) {
        String digits = raw == null ? "" : raw.replaceAll("[\\s()\\-+]", "");
        if (digits.matches("7\\d{10}")) digits = "8" + digits.substring(1);
        if (!digits.matches("8\\d{10}")) {
            throw ApiException.badRequest("BAD_PHONE", "Нөмір 11 саннан тұруы керек: 87001234567");
        }
        return digits;
    }
}
