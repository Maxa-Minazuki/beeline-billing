package kz.beeline.billing;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Толық сценарийлер: тіркелу → кабинет → толтыру → шот → төлем, және қателер. */
@SpringBootTest
@AutoConfigureMockMvc
class ApiFlowTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    static final AtomicInteger seq = new AtomicInteger(100);

    String newPhone() { return "8705000" + String.format("%04d", seq.incrementAndGet()); }

    ResultActions post(String url, String token, String body) throws Exception {
        var r = org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(url).contentType(MediaType.APPLICATION_JSON).content(body == null ? "{}" : body);
        if (token != null) r.header("Authorization", "Bearer " + token);
        return mvc.perform(r);
    }

    ResultActions put(String url, String token, String body) throws Exception {
        return mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put(url)
                .contentType(MediaType.APPLICATION_JSON).content(body).header("Authorization", "Bearer " + token));
    }

    ResultActions get(String url, String token) throws Exception {
        var r = org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(url);
        if (token != null) r.header("Authorization", "Bearer " + token);
        return mvc.perform(r);
    }

    JsonNode body(ResultActions r) throws Exception { return json.readTree(r.andReturn().getResponse().getContentAsString()); }

    String register(String phone, String tariff) throws Exception {
        var r = post("/api/auth/register", null, """
                {"name":"Дана","phone":"%s","password":"Secret123","tariff":"%s"}""".formatted(phone, tariff))
                .andExpect(status().isCreated());
        return body(r).get("token").asText();
    }

    @Test
    void fullFlow_registerTopUpInvoicePay() throws Exception {
        String token = register(newPhone(), "LITE");
        var me = body(get("/api/me", token).andExpect(status().isOk()));
        assertThat(me.get("balance").asLong()).isEqualTo(2_000);          // сәлемдесу бонусы
        assertThat(me.get("tariff").get("code").asText()).isEqualTo("LITE");

        post("/api/me/usage", token, "{\"gb\":7,\"minutes\":120}").andExpect(status().isOk());
        // Lite: 1500 + 2*100 + 20*10 = 1900
        var inv = body(post("/api/invoices", token, null).andExpect(status().isCreated()));
        assertThat(inv.get("invoice").get("total").asLong()).isEqualTo(1_900);
        assertThat(inv.get("invoice").get("status").asText()).isEqualTo("UNPAID");
        assertThat(inv.get("me").get("usedGb").asInt()).isZero();         // жаңа кезең

        long id = inv.get("invoice").get("id").asLong();
        var paid = body(post("/api/invoices/" + id + "/pay", token, null).andExpect(status().isOk()));
        assertThat(paid.get("invoice").get("status").asText()).isEqualTo("PAID");
        assertThat(paid.get("me").get("balance").asLong()).isEqualTo(100);

        post("/api/invoices/" + id + "/pay", token, null).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("ALREADY_PAID"));

        var payments = body(get("/api/me/payments", token).andExpect(status().isOk()));
        assertThat(payments.size()).isEqualTo(2);                         // бонус + шот

        String csv = get("/api/invoices/export", token).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(csv).contains("INV-").contains("PAID");
    }

    @Test
    void insufficientFunds_keepsInvoiceUnpaid_thenTopUpAndPay() throws Exception {
        String token = register(newPhone(), "PREMIUM");                  // 5000 > 2000 бонус
        long id = body(post("/api/invoices", token, null)).get("invoice").get("id").asLong();
        post("/api/invoices/" + id + "/pay", token, null)
                .andExpect(status().isPaymentRequired())
                .andExpect(jsonPath("$.error").value("INSUFFICIENT_FUNDS"))
                .andExpect(jsonPath("$.missing").value(3000));
        post("/api/invoices", token, null).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error").value("UNPAID_EXISTS"));
        assertThat(body(get("/api/me", token)).get("unpaidInvoice").asText()).startsWith("INV-");

        post("/api/me/topup", token, "{\"amount\":3000}").andExpect(status().isOk());
        post("/api/invoices/" + id + "/pay", token, null).andExpect(status().isOk())
                .andExpect(jsonPath("$.me.balance").value(0));
    }

    @Test
    void registration_validation() throws Exception {
        String phone = newPhone();
        register(phone, "STANDARD");
        post("/api/auth/register", null, """
                {"name":"Дана","phone":"%s","password":"Secret123"}""".formatted(phone))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error").value("PHONE_TAKEN"));
        post("/api/auth/register", null, "{\"name\":\"Дана\",\"phone\":\"123\",\"password\":\"Secret123\"}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("BAD_PHONE"));
        post("/api/auth/register", null, "{\"name\":\"Дана\",\"phone\":\"" + newPhone() + "\",\"password\":\"short\"}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("password"));
        post("/api/auth/register", null, "{\"name\":\"<script>\",\"phone\":\"" + newPhone() + "\",\"password\":\"Secret123\"}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.field").value("name"));
    }

    @Test
    void phone_isNormalized() throws Exception {
        String digits = newPhone().substring(1);                         // 10 сан
        post("/api/auth/register", null, """
                {"name":"Әли","phone":"+7 (%s) %s-%s-%s","password":"Secret123"}"""
                .formatted(digits.substring(0, 3), digits.substring(3, 6), digits.substring(6, 8), digits.substring(8)))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.me.phone").value("8" + digits));
    }

    @Test
    void login_seededAccount_andWrongPasswordLockout() throws Exception {
        var ok = body(post("/api/auth/login", null, "{\"phone\":\"87001234567\",\"password\":\"Ayazhan2026\"}").andExpect(status().isOk()));
        assertThat(ok.get("me").get("name").asText()).isEqualTo("Аяжан");
        assertThat(ok.get("me").get("balance").asLong()).isEqualTo(15_800);
        String token = ok.get("token").asText();
        assertThat(body(get("/api/invoices", token)).size()).isEqualTo(2);

        String phone = newPhone();
        register(phone, "LITE");
        for (int i = 0; i < 5; i++) {
            post("/api/auth/login", null, "{\"phone\":\"" + phone + "\",\"password\":\"Wrong1234\"}")
                    .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.error").value("BAD_CREDENTIALS"));
        }
        post("/api/auth/login", null, "{\"phone\":\"" + phone + "\",\"password\":\"Secret123\"}")
                .andExpect(status().isTooManyRequests());
    }

    @Test
    void security_tokensAndOwnership() throws Exception {
        get("/api/me", null).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.error").value("UNAUTHORIZED"));
        get("/api/me", "garbage.token.value").andExpect(status().isUnauthorized());
        get("/api/tariffs", null).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(3));

        String a = register(newPhone(), "LITE");
        String b = register(newPhone(), "LITE");
        long invA = body(post("/api/invoices", a, null)).get("invoice").get("id").asLong();
        post("/api/invoices/" + invA + "/pay", b, null).andExpect(status().isNotFound());   // бөтен шот
    }

    @Test
    void account_changes_validation() throws Exception {
        String token = register(newPhone(), "STANDARD");
        put("/api/me/tariff", token, "{\"tariff\":\"STANDARD\"}").andExpect(status().isBadRequest());
        put("/api/me/tariff", token, "{\"tariff\":\"PREMIUM\"}").andExpect(status().isOk()).andExpect(jsonPath("$.tariff.code").value("PREMIUM"));
        put("/api/me/tariff", token, "{\"tariff\":\"GOLD\"}").andExpect(status().isBadRequest());
        put("/api/me/extra", token, "{\"enabled\":true}").andExpect(status().isOk()).andExpect(jsonPath("$.allowanceGb").value(25));
        post("/api/me/topup", token, "{\"amount\":50}").andExpect(status().isBadRequest());
        post("/api/me/topup", token, "{\"amount\":-500}").andExpect(status().isBadRequest());
        post("/api/me/usage", token, "{\"gb\":-1,\"minutes\":0}").andExpect(status().isBadRequest());
    }

    @Test
    void settings_profilePasswordSecretReset() throws Exception {
        String phone = newPhone();
        String token = register(phone, "STANDARD");

        var me = body(put("/api/me/profile", token, "{\"name\":\"Дана   Сериккызы\",\"avatarColor\":\"#ff6b35\"}").andExpect(status().isOk()));
        assertThat(me.get("name").asText()).isEqualTo("Дана Сериккызы");
        assertThat(me.get("avatarColor").asText()).isEqualTo("#FF6B35");
        put("/api/me/profile", token, "{\"name\":\"Дана\",\"avatarColor\":\"red\"}").andExpect(status().isBadRequest());

        // құпия сұрақ жоқ → қалпына келтіру мүмкін емес
        post("/api/auth/question", null, "{\"phone\":\"" + phone + "\"}").andExpect(status().isNotFound());
        put("/api/me/secret", token, "{\"password\":\"wrong\",\"question\":\"Қала?\",\"answer\":\"Алматы\"}").andExpect(status().isForbidden());
        put("/api/me/secret", token, "{\"password\":\"Secret123\",\"question\":\"Қала?\",\"answer\":\"Алматы\"}").andExpect(status().isOk());
        var q = body(post("/api/auth/question", null, "{\"phone\":\"" + phone + "\"}").andExpect(status().isOk()));
        assertThat(q.get("question").asText()).isEqualTo("Қала?");

        // құпиясөзді ауыстыру → ескі токен жарамсыз
        put("/api/me/password", token, "{\"oldPassword\":\"bad\",\"newPassword\":\"Newpass123\"}").andExpect(status().isForbidden());
        var changed = body(put("/api/me/password", token, "{\"oldPassword\":\"Secret123\",\"newPassword\":\"Newpass123\"}").andExpect(status().isOk()));
        get("/api/me", token).andExpect(status().isUnauthorized());
        String t2 = changed.get("token").asText();
        get("/api/me", t2).andExpect(status().isOk());

        // жауап регистрге тәуелді емес
        post("/api/auth/reset", null, "{\"phone\":\"" + phone + "\",\"answer\":\"Самара\",\"newPassword\":\"Reset1234\"}").andExpect(status().isUnauthorized());
        var reset = body(post("/api/auth/reset", null, "{\"phone\":\"" + phone + "\",\"answer\":\"  алматы \",\"newPassword\":\"Reset1234\"}").andExpect(status().isOk()));
        get("/api/me", t2).andExpect(status().isUnauthorized());
        post("/api/auth/login", null, "{\"phone\":\"" + phone + "\",\"password\":\"Reset1234\"}").andExpect(status().isOk());
        assertThat(reset.get("token").asText()).isNotBlank();
    }

    @Test
    void deleteAccount_removesEverything() throws Exception {
        String phone = newPhone();
        String token = register(phone, "LITE");
        post("/api/me/usage", token, "{\"gb\":1,\"minutes\":1}").andExpect(status().isOk());
        post("/api/invoices", token, null).andExpect(status().isCreated());

        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete("/api/me")
                .contentType(MediaType.APPLICATION_JSON).content("{\"password\":\"nope\"}").header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete("/api/me")
                .contentType(MediaType.APPLICATION_JSON).content("{\"password\":\"Secret123\"}").header("Authorization", "Bearer " + token))
                .andExpect(status().isNoContent());
        get("/api/me", token).andExpect(status().isUnauthorized());
        post("/api/auth/login", null, "{\"phone\":\"" + phone + "\",\"password\":\"Secret123\"}").andExpect(status().isUnauthorized());
        register(phone, "LITE");   // нөмір қайта бос
    }

    @Test
    void seededAccount_hasSecretQuestion() throws Exception {
        var q = body(post("/api/auth/question", null, "{\"phone\":\"87001234567\"}").andExpect(status().isOk()));
        assertThat(q.get("question").asText()).isNotBlank();
    }
}
