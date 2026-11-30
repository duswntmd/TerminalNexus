package kr.pe.tn.domain.stock.service;

import kr.pe.tn.domain.stock.dto.StockDTO;
import kr.pe.tn.domain.stock.entity.StockOrderEntity;
import kr.pe.tn.domain.stock.entity.StockTradeEntity;
import kr.pe.tn.domain.user.entity.UserEntity;
import kr.pe.tn.domain.user.entity.UserRoleType;
import kr.pe.tn.domain.user.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** 모의 주식 주문 흐름 (실제 DB, 시험 뒤 되돌림) */
@SpringBootTest
@Transactional
class StockOrderFlowTest {

    @Autowired StockService stockService;
    @Autowired UserRepository userRepository;

    private UserEntity newUser() {
        return userRepository.save(UserEntity.builder()
                .username("stocktest-" + System.nanoTime()).password("x")
                .roleType(UserRoleType.USER).nickname("주식시험").build());
    }

    private static StockDTO.OrderRequest order(String ticker, StockTradeEntity.TradeType side, StockOrderEntity.OrderType type, Long price, long qty) {
        StockDTO.OrderRequest r = new StockDTO.OrderRequest();
        r.setTicker(ticker);
        r.setTradeType(side);
        r.setOrderType(type);
        r.setPrice(price);
        r.setQuantity(qty);
        return r;
    }

    @Test
    void buySellRealizeAndReset() {
        UserEntity u = newUser();
        StockDTO.WalletResponse start = stockService.getWallet(u);
        assertEquals(StockService.INITIAL_CASH, start.getTotalAsset());

        // 1. 시장가 매수: 현금으로 살 수 있을 만큼 크게 → 여러 호가에 걸쳐 체결될 수 있음
        long price = stockService.getAllStocks().stream().filter(s -> s.getTicker().equals("LOTTO")).findFirst().orElseThrow().getCurrentPrice();
        long qty = Math.max(1, (StockService.INITIAL_CASH / 2) / price);
        StockDTO.OrderResult r = stockService.createOrder(u, order("LOTTO", StockTradeEntity.TradeType.BUY, StockOrderEntity.OrderType.MARKET, null, qty));
        assertEquals(qty, r.getFilledQuantity(), r.getMessage());
        assertEquals(0, r.getPendingQuantity());
        List<StockDTO.HoldingResponse> holdings = stockService.getHoldings(u);
        assertEquals(qty, holdings.get(0).getQuantity());
        List<StockDTO.TradeHistoryResponse> trades = stockService.getTradeHistory(u);
        long paid = trades.stream().mapToLong(t -> t.getAmount() + t.getFee()).sum();
        StockDTO.WalletResponse afterBuy = stockService.getWallet(u);
        assertEquals(StockService.INITIAL_CASH - paid, afterBuy.getCash(), "현금 = 처음 − (체결금액 + 수수료)");

        // 2. 돈이 모자라면 거절
        assertThrows(IllegalStateException.class, () ->
                stockService.createOrder(u, order("LOTTO", StockTradeEntity.TradeType.BUY, StockOrderEntity.OrderType.MARKET, null, qty * 10)));

        // 3. 가진 것보다 많이 팔 수 없음
        assertThrows(IllegalStateException.class, () ->
                stockService.createOrder(u, order("LOTTO", StockTradeEntity.TradeType.SELL, StockOrderEntity.OrderType.MARKET, null, qty + 1)));

        // 4. 전량 시장가 매도 → 실현손익 기록, 현금만 남음
        StockDTO.OrderResult s = stockService.createOrder(u, order("LOTTO", StockTradeEntity.TradeType.SELL, StockOrderEntity.OrderType.MARKET, null, qty));
        assertEquals(qty, s.getFilledQuantity(), s.getMessage());
        assertTrue(stockService.getHoldings(u).isEmpty());
        StockDTO.WalletResponse afterSell = stockService.getWallet(u);
        long realized = stockService.getTradeHistory(u).stream()
                .filter(t -> t.getRealizedProfit() != null).mapToLong(StockDTO.TradeHistoryResponse::getRealizedProfit).sum();
        assertEquals(realized, afterSell.getRealizedProfit());
        long buyFees = trades.stream().mapToLong(StockDTO.TradeHistoryResponse::getFee).sum();
        // 원금 + 실현손익 − 매수 수수료(평균단가에 들어가지 않은 돈) − 평균단가 반올림 차이 = 남은 현금
        long diff = afterSell.getCash() - (StockService.INITIAL_CASH + realized - buyFees);
        assertTrue(Math.abs(diff) <= qty, "현금과 실현손익이 맞아야 함 (차이 " + diff + ")");

        // 5. 지정가 매수: 현재가보다 한참 낮으면 미체결로 대기, 주문 금액이 묶임
        long low = StockRules.ceilToTick((long) (price * 0.75));
        StockDTO.OrderResult pend = stockService.createOrder(u, order("LOTTO", StockTradeEntity.TradeType.BUY, StockOrderEntity.OrderType.LIMIT, low, 10));
        assertEquals(10, pend.getPendingQuantity());
        assertEquals(1, stockService.getPendingOrders(u).size());
        assertTrue(stockService.getWallet(u).getReservedCash() >= low * 10);

        // 6. 계좌 초기화
        stockService.resetAccount(u);
        StockDTO.WalletResponse reset = stockService.getWallet(u);
        assertEquals(StockService.INITIAL_CASH, reset.getCash());
        assertEquals(0, reset.getReservedCash());
        assertEquals(0, reset.getRealizedProfit());
        assertTrue(stockService.getHoldings(u).isEmpty());
        assertTrue(stockService.getPendingOrders(u).isEmpty());
        assertTrue(stockService.getTradeHistory(u).isEmpty());
    }
}
