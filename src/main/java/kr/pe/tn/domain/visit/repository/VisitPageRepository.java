package kr.pe.tn.domain.visit.repository;

import kr.pe.tn.domain.visit.entity.VisitPage;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;

public interface VisitPageRepository extends JpaRepository<VisitPage, Long> {

    /** 그날 그 페이지 조회 수 +1 (없으면 1로 시작) */
    @Modifying
    @Query(value = "INSERT INTO visit_page (visit_day, path, views) VALUES (:day, :path, 1) ON DUPLICATE KEY UPDATE views = views + 1", nativeQuery = true)
    int addView(@Param("day") LocalDate day, @Param("path") String path);

    @Query("SELECT COALESCE(SUM(p.views), 0) FROM VisitPage p WHERE p.day BETWEEN :from AND :to")
    long viewsBetween(@Param("from") LocalDate from, @Param("to") LocalDate to);

    /** [날짜, 조회 수] */
    @Query("SELECT p.day, SUM(p.views) FROM VisitPage p WHERE p.day >= :from GROUP BY p.day")
    List<Object[]> dailyFrom(@Param("from") LocalDate from);

    /** [페이지, 조회 수] 많이 본 순 */
    @Query("SELECT p.path, SUM(p.views) FROM VisitPage p WHERE p.day BETWEEN :from AND :to GROUP BY p.path ORDER BY SUM(p.views) DESC")
    List<Object[]> topBetween(@Param("from") LocalDate from, @Param("to") LocalDate to, Pageable pageable);

    @Modifying
    @Query("DELETE FROM VisitPage p WHERE p.day < :before")
    int deleteBefore(@Param("before") LocalDate before);
}
