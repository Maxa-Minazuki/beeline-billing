package kz.beeline.billing.web;

import jakarta.validation.Valid;
import kz.beeline.billing.dto.Dtos.*;
import kz.beeline.billing.security.CurrentUser;
import kz.beeline.billing.service.AccountService;
import kz.beeline.billing.service.BillingService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Жеке кабинет: профиль, баланс, тариф, қызметтер, пайдалану. */
@RestController
@RequestMapping("/api/me")
public class AccountController {
    private final BillingService billing;
    private final AccountService account;

    public AccountController(BillingService billing, AccountService account) { this.billing = billing; this.account = account; }

    @PutMapping("/profile")
    public MeDto profile(@Valid @RequestBody ProfileRequest r) { return account.updateProfile(CurrentUser.id(), r); }

    @PutMapping("/password")
    public AuthResponse password(@Valid @RequestBody PasswordRequest r) { return account.changePassword(CurrentUser.id(), r); }

    @PutMapping("/secret")
    public MeDto secret(@Valid @RequestBody SecretRequest r) { return account.setSecret(CurrentUser.id(), r); }

    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@Valid @RequestBody DeleteRequest r) { account.delete(CurrentUser.id(), r); }

    @GetMapping
    public MeDto me() { return billing.me(CurrentUser.id()); }

    @PostMapping("/topup")
    public MeDto topUp(@Valid @RequestBody TopUpRequest r) { return billing.topUp(CurrentUser.id(), r.amount()); }

    @PutMapping("/tariff")
    public MeDto tariff(@Valid @RequestBody TariffRequest r) { return billing.changeTariff(CurrentUser.id(), r.tariff()); }

    @PutMapping("/extra")
    public MeDto extra(@RequestBody ExtraRequest r) { return billing.setExtraInternet(CurrentUser.id(), r.enabled()); }

    @PostMapping("/usage")
    public MeDto usage(@Valid @RequestBody UsageRequest r) { return billing.addUsage(CurrentUser.id(), r.gb(), r.minutes()); }

    @GetMapping("/payments")
    public List<PaymentDto> payments() { return billing.payments(CurrentUser.id()); }
}
