package kr.pe.tn.domain.admin.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

/** 사이트 맨 위 공지 띠 (한 줄만 쓴다, id = 1) */
@Entity
@Table(name = "site_notice")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class SiteNoticeEntity {

    public static final long ID = 1L;

    @Id
    private Long id;

    @Column(nullable = false, length = 300)
    private String message;

    /** info(안내) / warn(점검·주의) */
    @Column(nullable = false, length = 10)
    private String level;

    @Column(nullable = false)
    private boolean active;

    @Column(nullable = false)
    private LocalDateTime updatedAt;

    public static SiteNoticeEntity empty() {
        SiteNoticeEntity n = new SiteNoticeEntity();
        n.id = ID;
        n.message = "";
        n.level = "info";
        n.active = false;
        n.updatedAt = LocalDateTime.now();
        return n;
    }

    public void update(String message, String level, boolean active) {
        this.message = message;
        this.level = level;
        this.active = active;
        this.updatedAt = LocalDateTime.now();
    }
}
