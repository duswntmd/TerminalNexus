package kr.pe.tn.domain.visit.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDate;

/**
 * 하루 방문자 한 명 = 한 줄. IP 원본은 저장하지 않고, 그날만 쓰는 열쇠로 섞은 암호값(hash)만 둔다.
 * 같은 날 같은 사람은 hash 가 같아 한 번만 세고, 날이 바뀌면 다른 값이 되어 날짜를 넘어 사람을 추적할 수 없다.
 */
@Entity
@Table(name = "visit_visitor", uniqueConstraints = @UniqueConstraint(name = "uk_visit_visitor_day_hash", columnNames = {"visit_day", "visitor_hash"}))
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class VisitVisitor {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "visit_day", nullable = false)
    private LocalDate day;

    @Column(name = "visitor_hash", nullable = false, length = 64)
    private String hash;
}
