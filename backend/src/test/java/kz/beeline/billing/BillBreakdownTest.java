package kz.beeline.billing;

import kz.beeline.billing.model.BillBreakdown;
import kz.beeline.billing.model.Subscriber;
import kz.beeline.billing.model.Tariff;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/** Шот есебінің ережелері — сайттағы демомен бірдей. */
class BillBreakdownTest {

    private Subscriber sub(Tariff t, boolean extra, int gb, int min) {
        Subscriber s = new Subscriber("Тест", "87000000000", "x", t);
        s.setExtraInternet(extra);
        s.addUsage(gb, min);
        return s;
    }

    @Test
    void withinLimits_onlyMonthlyFee() {
        BillBreakdown b = BillBreakdown.of(sub(Tariff.STANDARD, false, 10, 200));
        assertThat(b.total()).isEqualTo(3_000);
        assertThat(b.extraGb()).isZero();
        assertThat(b.extraMinutes()).isZero();
    }

    @Test
    void overLimits_chargedPerGbAndMinute() {
        // Premium: 5000 + (25-20)*100 + (550-500)*10 = 6000
        BillBreakdown b = BillBreakdown.of(sub(Tariff.PREMIUM, false, 25, 550));
        assertThat(b.extraGbCost()).isEqualTo(500);
        assertThat(b.extraMinutesCost()).isEqualTo(500);
        assertThat(b.total()).isEqualTo(6_000);
    }

    @Test
    void extraInternet_adds5GbAndCosts1000() {
        // Lite + Extra: лимит 10 GB, 9 GB қолданды → асып кету жоқ; 1500 + 1000
        BillBreakdown b = BillBreakdown.of(sub(Tariff.LITE, true, 9, 50));
        assertThat(b.extraGb()).isZero();
        assertThat(b.addons()).isEqualTo(1_000);
        assertThat(b.total()).isEqualTo(2_500);
    }
}
