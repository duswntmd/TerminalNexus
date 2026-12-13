package kr.pe.tn.domain.lyricquiz.entity;

import jakarta.persistence.*;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import java.time.LocalDateTime;

/**
 * 노래 가사 맞히기 문제 한 개.
 * 음원은 저장하지 않고 공식 유튜브 영상의 구간(startSec~endSec)만 재생한다.
 * lyric은 정답을 대괄호로 감싼 한 줄 (예: "어제보다 [오늘] 더"), wrongChoices는 오답 4개를 줄바꿈으로 이은 것.
 */
@Entity
@EntityListeners(AuditingEntityListener.class)
@Table(name = "lyric_quiz")
public class LyricQuizEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "youtube_id", nullable = false, length = 11)
    private String youtubeId;

    @Column(name = "start_sec", nullable = false)
    private int startSec;

    @Column(name = "end_sec", nullable = false)
    private int endSec;

    @Column(nullable = false, length = 100)
    private String title;

    @Column(nullable = false, length = 100)
    private String artist;

    @Column(nullable = false, length = 300)
    private String lyric;

    @Column(name = "wrong_choices", nullable = false, length = 400)
    private String wrongChoices;

    @Column(nullable = false)
    private boolean enabled = true;

    /** 영상 채널 이름 (등록할 때 확인한 것, 관리 목록에 표시) */
    @Column(length = 100)
    private String channel;

    @CreatedDate
    @Column(name = "created_date", updatable = false)
    private LocalDateTime createdDate;

    protected LyricQuizEntity() {
    }

    public LyricQuizEntity(String youtubeId, int startSec, int endSec, String title, String artist,
                           String lyric, String wrongChoices, boolean enabled, String channel) {
        update(youtubeId, startSec, endSec, title, artist, lyric, wrongChoices, enabled, channel);
    }

    public void update(String youtubeId, int startSec, int endSec, String title, String artist,
                       String lyric, String wrongChoices, boolean enabled, String channel) {
        this.channel = channel;
        this.youtubeId = youtubeId;
        this.startSec = startSec;
        this.endSec = endSec;
        this.title = title;
        this.artist = artist;
        this.lyric = lyric;
        this.wrongChoices = wrongChoices;
        this.enabled = enabled;
    }

    public Long getId() { return id; }
    public String getYoutubeId() { return youtubeId; }
    public int getStartSec() { return startSec; }
    public int getEndSec() { return endSec; }
    public String getTitle() { return title; }
    public String getArtist() { return artist; }
    public String getLyric() { return lyric; }
    public String getWrongChoices() { return wrongChoices; }
    public boolean isEnabled() { return enabled; }
    public String getChannel() { return channel; }
    public LocalDateTime getCreatedDate() { return createdDate; }
}
