package kz.beeline.billing.dto;

import jakarta.validation.constraints.*;
import kz.beeline.billing.model.*;

import java.time.Instant;

/** API кіріс/шығыс деректері (record — тек деректер, логикасыз). */
public final class Dtos {
    private Dtos() { }

    /* ── кіріс ── */

    public record RegisterRequest(
            @NotBlank(message = "Атыңызды жазыңыз")
            @Size(min = 2, max = 40, message = "Аты 2–40 әріп болуы керек")
            @Pattern(regexp = "^[\\p{L}][\\p{L} '\\-]*$", message = "Атында тек әріптер болуы керек")
            String name,
            @NotBlank(message = "Нөміріңізді жазыңыз")
            String phone,
            @NotBlank(message = "Құпиясөз жазыңыз")
            @Size(min = 8, max = 64, message = "Құпиясөз кемінде 8 таңба болуы керек")
            @Pattern(regexp = "^(?=.*\\p{L})(?=.*\\d).+$", message = "Құпиясөзде әріп пен сан болуы керек")
            String password,
            Tariff tariff,
            @Size(max = 80, message = "Сұрақ тым ұзын") String secretQuestion,
            @Size(max = 60, message = "Жауап тым ұзын") String secretAnswer) { }

    public record ProfileRequest(
            @NotBlank(message = "Атыңызды жазыңыз")
            @Size(min = 2, max = 40, message = "Аты 2–40 әріп болуы керек")
            @Pattern(regexp = "^[\\p{L}][\\p{L} '\\-]*$", message = "Атында тек әріптер болуы керек")
            String name,
            @Pattern(regexp = "^#[0-9A-Fa-f]{6}$", message = "Түс форматы қате") String avatarColor) { }

    public record PasswordRequest(
            @NotBlank(message = "Қазіргі құпиясөзді жазыңыз") String oldPassword,
            @NotBlank(message = "Жаңа құпиясөз жазыңыз")
            @Size(min = 8, max = 64, message = "Құпиясөз кемінде 8 таңба болуы керек")
            @Pattern(regexp = "^(?=.*\\p{L})(?=.*\\d).+$", message = "Құпиясөзде әріп пен сан болуы керек")
            String newPassword) { }

    public record SecretRequest(
            @NotBlank(message = "Құпиясөзді жазыңыз") String password,
            @NotBlank(message = "Сұрақты жазыңыз") @Size(max = 80, message = "Сұрақ тым ұзын") String question,
            @NotBlank(message = "Жауапты жазыңыз") @Size(max = 60, message = "Жауап тым ұзын") String answer) { }

    public record DeleteRequest(@NotBlank(message = "Құпиясөзді жазыңыз") String password) { }

    public record QuestionRequest(@NotBlank(message = "Нөміріңізді жазыңыз") String phone) { }
    public record QuestionResponse(String question) { }

    public record ResetRequest(
            @NotBlank(message = "Нөміріңізді жазыңыз") String phone,
            @NotBlank(message = "Жауапты жазыңыз") String answer,
            @NotBlank(message = "Жаңа құпиясөз жазыңыз")
            @Size(min = 8, max = 64, message = "Құпиясөз кемінде 8 таңба болуы керек")
            @Pattern(regexp = "^(?=.*\\p{L})(?=.*\\d).+$", message = "Құпиясөзде әріп пен сан болуы керек")
            String newPassword) { }

    public record LoginRequest(
            @NotBlank(message = "Нөміріңізді жазыңыз") String phone,
            @NotBlank(message = "Құпиясөз жазыңыз") String password) { }

    public record TopUpRequest(
            @Min(value = 100, message = "Ең аз сома — 100 ₸")
            @Max(value = 500_000, message = "Бір реттік ең көп сома — 500 000 ₸")
            long amount) { }

    public record TariffRequest(@NotNull(message = "Тарифті таңдаңыз") Tariff tariff) { }

    public record ExtraRequest(boolean enabled) { }

    public record UsageRequest(
            @Min(value = 0, message = "Мән теріс болмауы керек") @Max(value = 50, message = "Бір ретте 50 GB-тан көп емес") int gb,
            @Min(value = 0, message = "Мән теріс болмауы керек") @Max(value = 1000, message = "Бір ретте 1000 минуттан көп емес") int minutes) { }

    /* ── шығыс ── */

    public record TariffDto(String code, String title, long price, int gb, int minutes, String note) {
        public static TariffDto of(Tariff t) {
            return new TariffDto(t.name(), t.getTitle(), t.getMonthlyPrice(), t.getIncludedGb(), t.getIncludedMinutes(), t.getNote());
        }
    }

    public record MeDto(Long id, String name, String phone, TariffDto tariff, long balance, boolean extraInternet,
                        int usedGb, int usedMinutes, int allowanceGb, int allowanceMinutes,
                        BillBreakdown bill, String unpaidInvoice, Instant memberSince,
                        String avatarColor, String secretQuestion) {
        public static MeDto of(Subscriber s, String unpaidInvoice) {
            return new MeDto(s.getId(), s.getName(), s.getPhone(), TariffDto.of(s.getTariff()), s.getBalance(), s.isExtraInternet(),
                    s.getUsedGb(), s.getUsedMinutes(), s.allowanceGb(), s.allowanceMinutes(),
                    BillBreakdown.of(s), unpaidInvoice, s.getCreatedAt(), s.getAvatarColor(), s.getSecretQuestion());
        }
    }

    public record AuthResponse(String token, MeDto me) { }

    public record InvoiceDto(Long id, String number, String tariff, long base, int usedGb, int usedMinutes,
                             int extraGb, long extraGbCost, int extraMinutes, long extraMinutesCost, long addons,
                             long total, InvoiceStatus status, Instant createdAt, Instant paidAt) {
        public static InvoiceDto of(Invoice i) {
            return new InvoiceDto(i.getId(), i.getNumber(), i.getTariff().getTitle(), i.getBaseAmount(), i.getUsedGb(), i.getUsedMinutes(),
                    i.getExtraGb(), i.getExtraGbCost(), i.getExtraMinutes(), i.getExtraMinutesCost(), i.getAddonsAmount(),
                    i.getTotal(), i.getStatus(), i.getCreatedAt(), i.getPaidAt());
        }
    }

    public record PaymentDto(Long id, PaymentType type, long amount, long balanceAfter, String description, Instant createdAt) {
        public static PaymentDto of(Payment p) {
            return new PaymentDto(p.getId(), p.getType(), p.getAmount(), p.getBalanceAfter(), p.getDescription(), p.getCreatedAt());
        }
    }

    /** Шот әрекетінің нәтижесі: шоттың өзі және жаңарған профиль. */
    public record InvoiceResult(InvoiceDto invoice, MeDto me) { }
}
