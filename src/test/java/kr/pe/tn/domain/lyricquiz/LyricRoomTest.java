package kr.pe.tn.domain.lyricquiz;

import kr.pe.tn.domain.lyricquiz.room.LyricRoom;
import kr.pe.tn.domain.lyricquiz.service.LyricQuizService.Question;
import kr.pe.tn.domain.lyricquiz.service.LyricQuizService.Round;
import kr.pe.tn.domain.lyricquiz.service.YoutubeInfoService;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Method;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** 여럿이 하기 방의 진행 순서와 점수, 정답이 공개 전에 새지 않는지. 영상 채널 판정. */
class LyricRoomTest {

    private static List<Question> questions(int n) {
        return java.util.stream.IntStream.range(0, n).mapToObj(i -> new Question(
                new Round((long) i, "abcdefghijk", 10, 20, "앞 ", " 뒤", List.of("가", "나", "다", "라", "마")),
                "나", "곡" + i, "가수")).toList();
    }

    @Test
    void roundFlowAndScore() throws Exception {
        LyricRoom room = new LyricRoom("방", "방장", 5);
        room.join("손님");
        assertThatThrownBy(() -> room.start("손님", n -> questions(n))).hasMessage("not_host");
        room.start("방장", n -> questions(2));

        LyricRoom.State s = room.toState();
        assertThat(s.status()).isEqualTo("PLAYING");
        assertThat(s.phase()).isEqualTo("QUESTION");
        assertThat(s.round().answer()).isNull();          // 공개 전에는 정답·곡 이름 없음
        assertThat(s.round().title()).isNull();

        // 노래가 나오기 전에는 못 고름
        assertThatThrownBy(() -> room.answer("방장", "나")).hasMessage("too_early");
        long playAt = s.playAt();
        room.tick(playAt); // 시간 경과 흉내: 아무 일 없음
        waitUntil(playAt);

        room.answer("방장", "나");
        s = room.toState();
        assertThat(s.phase()).isEqualTo("QUESTION");
        assertThat(s.players()).anyMatch(p -> p.nick().equals("방장") && p.answered() && p.pick() == null); // 고른 것은 숨김
        assertThatThrownBy(() -> room.answer("손님", "없는 보기")).hasMessage("bad_choice");
        room.answer("손님", "가");                          // 모두 골랐으니 바로 공개
        s = room.toState();
        assertThat(s.phase()).isEqualTo("REVEAL");
        assertThat(s.round().answer()).isEqualTo("나");
        LyricRoom.PlayerView host = s.players().get(0);
        assertThat(host.nick()).isEqualTo("방장");
        assertThat(host.score()).isBetween(100, 150);
        assertThat(s.players().get(1).score()).isZero();

        // 공개 시간이 지나면 다음 문제, 마지막 문제 뒤엔 끝
        assertThat(room.tick(s.phaseEndsAt())).isTrue();
        assertThat(room.toState().round().no()).isEqualTo(2);
        long end = room.toState().phaseEndsAt();
        room.tick(end);                                     // 시간 초과로 공개
        assertThat(room.toState().phase()).isEqualTo("REVEAL");
        room.tick(room.toState().phaseEndsAt());
        assertThat(room.toState().status()).isEqualTo("FINISHED");
    }

    @Test
    void hostLeavingPassesHost() {
        LyricRoom room = new LyricRoom("방", "방장", 5);
        room.join("손님");
        assertThat(room.leave("방장")).isFalse();
        assertThat(room.getHost()).isEqualTo("손님");
        assertThat(room.leave("손님")).isTrue();
    }

    @Test
    void roomIsLimitedToEight() {
        LyricRoom room = new LyricRoom("방", "p0", 5);
        for (int i = 1; i < LyricRoom.MAX_PLAYERS; i++) room.join("p" + i);
        assertThatThrownBy(() -> room.join("p9")).hasMessage("room_full");
    }

    @Test
    void videoVerdict() throws Exception {
        Method judge = YoutubeInfoService.class.getDeclaredMethod("judge", String.class, String.class, String.class);
        judge.setAccessible(true);
        assertThat(((YoutubeInfoService.VideoInfo) judge.invoke(null, "x", "가수 '노래' MV", "SOMETHING Entertainment")).verdict()).isEqualTo("ok");
        assertThat(((YoutubeInfoService.VideoInfo) judge.invoke(null, "x", "시청자와 함께하는 노래 가사 맞히기", "어느 방송인")).verdict()).isEqualTo("warn");
        assertThat(((YoutubeInfoService.VideoInfo) judge.invoke(null, "x", "노래 (cover)", "누군가")).verdict()).isEqualTo("warn");
        assertThat(((YoutubeInfoService.VideoInfo) judge.invoke(null, "x", "노래", "누군가")).verdict()).isEqualTo("check");
    }

    private static void waitUntil(long t) throws InterruptedException {
        long d = t - System.currentTimeMillis();
        if (d > 0) Thread.sleep(d + 5);
    }
}
