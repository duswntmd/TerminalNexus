package kr.pe.tn.domain.stock.service;

import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** 호가 따라가며 체결 계산 (스프링 없이) */
class BookDepthTest {

    /** 서버가 같은 분 안에 다시 켜지면 같은 시각의 봉이 둘 저장된다. 차트에 그대로 보내면 화면이 멈춘다 */
    @Test
    void candlesWithSameTimeAreMerged() {
        var list = new java.util.ArrayList<>(java.util.List.of(
                candle(60, 10, 12, 9, 11, 5), candle(60, 11, 15, 8, 14, 7), candle(60, 14, 14, 14, 13, 1), candle(120, 1, 1, 1, 1, 1)));
        StockService.mergeSameTime(list);
        assertEquals(java.util.List.of(candle(60, 10, 15, 8, 13, 13), candle(120, 1, 1, 1, 1, 1)), list);
    }

    private static kr.pe.tn.domain.stock.dto.StockDTO.CandleResponse candle(long time, long open, long high, long low, long close, long volume) {
        return kr.pe.tn.domain.stock.dto.StockDTO.CandleResponse.builder().time(time).open(open).high(high).low(low).close(close).volume(volume).build();
    }

    @Test
    void simQtyIsStableWithinWindow() {
        long a = BookDepth.simQty("NEXUS", true, 0, 50_100, 1000, 42);
        assertEquals(a, BookDepth.simQty("NEXUS", true, 0, 50_100, 1000, 42));
        assertTrue(a >= 800 && a <= 3200, "1호가 잔량은 틱 거래량의 0.8~3.2배: " + a);
        // 깊은 호가일수록 평균 잔량이 많다
        long shallow = 0, deep = 0;
        for (int w = 0; w < 200; w++) {
            shallow += BookDepth.simQty("HACK", false, 0, 12_000, 1000, w);
            deep += BookDepth.simQty("HACK", false, 9, 11_910, 1000, w);
        }
        assertTrue(deep > shallow * 3);
    }

    @Test
    void smallOrderFillsAtBestPrice() {
        BookDepth.Walk w = BookDepth.walk(true, 50_100, 10, 65_000, (level, price) -> 100);
        assertEquals(1, w.fills().size());
        assertEquals(50_100, w.avgPrice());
        assertEquals(10, w.filled());
        assertEquals(501_000, w.amount());
    }

    @Test
    void bigBuyWalksUpTheBook() {
        // 호가마다 100주 → 250주를 사면 50,100 / 50,200 / 50,300 에 100·100·50 (5만 원 이상은 100원 단위)
        BookDepth.Walk w = BookDepth.walk(true, 50_100, 250, 65_000, (level, price) -> 100);
        assertEquals(3, w.fills().size());
        assertEquals(50_300, w.lastPrice());
        assertEquals(100L * 50_100 + 100L * 50_200 + 50L * 50_300, w.amount());
        assertEquals(Math.round((double) w.amount() / 250), w.avgPrice());
    }

    @Test
    void limitStopsTheWalkAndLeavesRest() {
        BookDepth.Walk w = BookDepth.walk(true, 50_100, 500, 50_200, (level, price) -> 100);
        assertEquals(200, w.filled());
        assertEquals(300, w.remaining(500));
    }

    @Test
    void sellWalksDownAcrossTickSizeBoundary() {
        // 5,010 → 5,000 → 4,995 (호가 단위가 10원에서 5원으로 바뀌는 경계)
        BookDepth.Walk w = BookDepth.walk(false, 5_010, 300, 1, (level, price) -> 100);
        assertEquals(5_000, w.fills().get(1).price());
        assertEquals(4_995, w.lastPrice());
    }

    @Test
    void consumedLiquidityIsNotSoldTwice() {
        Map<Long, Long> left = new HashMap<>();
        BookDepth.Available av = (level, price) -> left.getOrDefault(price, 100L);
        BookDepth.Walk first = BookDepth.walk(true, 1_000, 150, 1_300, av);
        for (BookDepth.Fill f : first.fills()) left.put(f.price(), 100 - f.qty());
        BookDepth.Walk second = BookDepth.walk(true, 1_000, 10, 1_300, av);
        assertEquals(1_001, second.fills().get(0).price(), "1호가는 이미 다 팔려 2호가부터");
    }

    @Test
    void feesAreChargedPerFill() {
        BookDepth.Walk w = BookDepth.walk(true, 50_100, 250, 65_000, (level, price) -> 100);
        long expected = StockRules.fee(100L * 50_100) + StockRules.fee(100L * 50_200) + StockRules.fee(50L * 50_300);
        assertEquals(expected, BookDepth.fees(w));
    }
}
