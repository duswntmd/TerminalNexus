package kr.pe.tn.domain.learn;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

/**
 * 회원별 학습 기록 한 덩어리(JSON): 절차서 완료 단계, 작업 계획서, 명령 연습 기록, 저장한 글.
 * 브라우저 localStorage 와 같은 모양이라 서버는 내용을 해석하지 않고 크기·형식만 검사한다.
 * 회원 FK 를 걸지 않고 user_id 숫자만 둔다 — 탈퇴 때 UserService 가 직접 지운다.
 */
@Entity
@Table(name = "learn_progress", uniqueConstraints = @UniqueConstraint(name = "uk_learn_progress_user", columnNames = "user_id"))
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class LearnProgressEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Lob
    @Column(nullable = false, columnDefinition = "MEDIUMTEXT")
    private String data;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    public LearnProgressEntity(Long userId, String data) {
        this.userId = userId;
        update(data);
    }

    public void update(String data) {
        this.data = data;
        this.updatedAt = LocalDateTime.now();
    }
}
