package kr.pe.tn.domain.stock.repository;

import kr.pe.tn.domain.stock.entity.StockTradeEntity;
import kr.pe.tn.domain.user.entity.UserEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface StockTradeRepository extends JpaRepository<StockTradeEntity, Long> {

    /** 최근 거래 내역 최대 20건 */
    List<StockTradeEntity> findTop20ByUserOrderByTradedAtDesc(UserEntity user);

    /** 최근 거래 내역 최대 50건 */
    List<StockTradeEntity> findTop50ByUserOrderByTradedAtDesc(UserEntity user);

    List<StockTradeEntity> findByUser(UserEntity user);

    /** 실현손익 합계 */
    @Query("SELECT COALESCE(SUM(t.realizedProfit), 0) FROM StockTradeEntity t WHERE t.user = :user")
    long sumRealizedProfit(@Param("user") UserEntity user);
}
