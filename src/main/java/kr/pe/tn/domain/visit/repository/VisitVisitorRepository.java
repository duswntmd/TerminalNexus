package kr.pe.tn.domain.visit.repository;

import kr.pe.tn.domain.visit.entity.VisitVisitor;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;

public interface VisitVisitorRepository extends JpaRepository<VisitVisitor, Long> {

    /** 그날 처음 온 사람이면 한 줄 추가 (이미 있으면 아무것도 안 함) */
    @Modifying
    @Query(value = "INSERT IGNORE INTO visit_visitor (visit_day, visitor_hash) VALUES (:day, :hash)", nativeQuery = true)
    int addIfNew(@Param("day") LocalDate day, @Param("hash") String hash);

    @Query("SELECT COUNT(v) FROM VisitVisitor v WHERE v.day = :day")
    long countOn(@Param("day") LocalDate day);

    @Query("SELECT COUNT(v) FROM VisitVisitor v WHERE v.day BETWEEN :from AND :to")
    long countBetween(@Param("from") LocalDate from, @Param("to") LocalDate to);

    /** [날짜, 방문자 수] */
    @Query("SELECT v.day, COUNT(v) FROM VisitVisitor v WHERE v.day >= :from GROUP BY v.day")
    List<Object[]> dailyFrom(@Param("from") LocalDate from);

    @Modifying
    @Query("DELETE FROM VisitVisitor v WHERE v.day < :before")
    int deleteBefore(@Param("before") LocalDate before);
}
