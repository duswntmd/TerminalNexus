package kr.pe.tn.domain.lyricquiz.repository;

import kr.pe.tn.domain.lyricquiz.entity.LyricQuizEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface LyricQuizRepository extends JpaRepository<LyricQuizEntity, Long> {
    List<LyricQuizEntity> findByEnabledTrue();

    List<LyricQuizEntity> findAllByOrderByIdDesc();
}
