package kr.pe.tn.domain.learn;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface LearnProgressRepository extends JpaRepository<LearnProgressEntity, Long> {
    Optional<LearnProgressEntity> findByUserId(Long userId);

    void deleteByUserId(Long userId);

    long countByUpdatedAtAfter(java.time.LocalDateTime after);
}
