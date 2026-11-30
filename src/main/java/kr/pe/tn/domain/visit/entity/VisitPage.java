package kr.pe.tn.domain.visit.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDate;

/** 날짜·페이지별 조회 수 (하루에 페이지마다 한 줄) */
@Entity
@Table(name = "visit_page", uniqueConstraints = @UniqueConstraint(name = "uk_visit_page_day_path", columnNames = {"visit_day", "path"}))
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class VisitPage {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "visit_day", nullable = false)
    private LocalDate day;

    @Column(nullable = false, length = 120)
    private String path;

    @Column(nullable = false)
    private long views;
}
