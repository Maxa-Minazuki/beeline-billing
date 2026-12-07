package kz.beeline.billing.model;

/** Шоттың есебі: әр жолы бөлек, соңында жалпы сома. */
public record BillBreakdown(
        long base,
        int extraGb, long extraGbCost,
        int extraMinutes, long extraMinutesCost,
        long addons,
        long total) {

    /** Абоненттің ағымдағы пайдалануы бойынша шотты есептейді. */
    public static BillBreakdown of(Subscriber s) {
        Tariff t = s.getTariff();
        int extraGb = Math.max(0, s.getUsedGb() - s.allowanceGb());
        int extraMin = Math.max(0, s.getUsedMinutes() - s.allowanceMinutes());
        long gbCost = extraGb * Tariff.PRICE_PER_EXTRA_GB;
        long minCost = extraMin * Tariff.PRICE_PER_EXTRA_MIN;
        long addons = s.isExtraInternet() ? Tariff.EXTRA_INTERNET_PRICE : 0;
        long total = t.getMonthlyPrice() + gbCost + minCost + addons;
        return new BillBreakdown(t.getMonthlyPrice(), extraGb, gbCost, extraMin, minCost, addons, total);
    }
}
