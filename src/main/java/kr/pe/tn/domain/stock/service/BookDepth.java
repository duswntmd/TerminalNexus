package kr.pe.tn.domain.stock.service;

import java.util.ArrayList;
import java.util.List;

/**
 * 호가 잔량 모형과 "호가를 따라 올라가며 사기" 계산 (스프링 없이 시험할 수 있게 분리)
 *
 * - 시장 참여자 잔량은 (종목, 매수/매도, 가격, 6초 구간)으로 정해지는 값이라 같은 구간에서는 늘 같다.
 *   그래서 호가창에 보이는 잔량과 실제로 살 수 있는 잔량이 일치한다.
 * - 큰 주문은 1호가 잔량을 다 먹으면 2호가, 3호가로 넘어가며 체결된다 (슬리피지).
 */
public final class BookDepth {

    /** 잔량이 바뀌는 간격 */
    public static final long WINDOW_MS = 6_000L;

    private BookDepth() {
    }

    public static long window(long nowMs) {
        return nowMs / WINDOW_MS;
    }

    private static long mix(long x) {
        x ^= x >>> 33;
        x *= 0xff51afd7ed558ccdL;
        x ^= x >>> 33;
        x *= 0xc4ceb9fe1a85ec53L;
        x ^= x >>> 33;
        return x;
    }

    /**
     * 시장 참여자 잔량 (시뮬레이션)
     * @param level 1호가가 0
     */
    public static long simQty(String ticker, boolean ask, int level, long price, long tickVolume, long window) {
        long h = mix(ticker.hashCode() * 0x9E3779B97F4A7C15L ^ (ask ? 0x5bd1e995L : 0x1b873593L) ^ mix(price) ^ mix(window * 31 + 7));
        double u = (h >>> 11) * 0x1.0p-53; // 0 이상 1 미만
        return Math.max(1, Math.round(tickVolume * (2 + level * 1.2) * (0.4 + u * 1.2)));
    }

    /** 가격별 남은 잔량 */
    @FunctionalInterface
    public interface Available {
        long at(int level, long price);
    }

    public record Fill(long price, long qty) {
    }

    /** 체결 결과: 가격별 체결, 체결 수량 합, 체결 금액 합 */
    public record Walk(List<Fill> fills, long filled, long amount) {
        public long remaining(long ordered) {
            return ordered - filled;
        }

        public long lastPrice() {
            return fills.isEmpty() ? 0 : fills.get(fills.size() - 1).price();
        }

        /** 평균 체결가 (원 단위 반올림) */
        public long avgPrice() {
            return filled == 0 ? 0 : Math.round((double) amount / filled);
        }
    }

    /**
     * 매수: 매도1호가(best)부터 한 호가씩 올라가며 limit 까지 산다.
     * 매도: 매수1호가(best)부터 한 호가씩 내려가며 limit 까지 판다.
     * @param best 첫 호가 (매수면 매도1호가, 매도면 매수1호가)
     * @param limit 매수면 이 가격까지만, 매도면 이 가격 아래로는 안 감 (상·하한가 포함)
     */
    public static Walk walk(boolean buy, long best, long qty, long limit, Available available) {
        List<Fill> fills = new ArrayList<>();
        long left = qty;
        long amount = 0;
        long p = best;
        for (int level = 0; left > 0 && p > 0 && (buy ? p <= limit : p >= limit) && level < 2_000; level++) {
            long take = Math.min(left, Math.max(0, available.at(level, p)));
            if (take > 0) {
                fills.add(new Fill(p, take));
                amount += p * take;
                left -= take;
            }
            long next = buy ? StockRules.tickUp(p) : StockRules.tickDown(p);
            if (next == p) break; // 1원 아래로는 못 감
            p = next;
        }
        return new Walk(fills, qty - left, amount);
    }

    /** 가격별로 나눠 계산한 수수료 합 (체결 건마다 수수료가 붙는 것과 같게) */
    public static long fees(Walk w) {
        long sum = 0;
        for (Fill f : w.fills()) sum += StockRules.fee(f.price() * f.qty());
        return sum;
    }

    public static long taxes(Walk w) {
        long sum = 0;
        for (Fill f : w.fills()) sum += StockRules.tax(f.price() * f.qty());
        return sum;
    }
}
