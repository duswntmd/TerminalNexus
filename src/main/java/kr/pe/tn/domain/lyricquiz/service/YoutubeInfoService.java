package kr.pe.tn.domain.lyricquiz.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Locale;

/**
 * 문제 등록 때 영상이 어떤 채널 것인지 확인 (YouTube oEmbed, 키·요금 없음).
 * - 퍼가기가 막힌 영상은 oEmbed가 401을 주므로 "게임에서 재생할 수 없음"으로 알린다.
 * - 방송·커버·노래방 영상이면 진행자 목소리가 섞이므로 경고한다. 판단은 관리자가 한다.
 */
@Service
public class YoutubeInfoService {

    private static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(4)).build();
    private static final ObjectMapper JSON = new ObjectMapper();

    /** 제목·채널에 있으면 공식 음원이 아닐 가능성이 큰 말 */
    private static final List<String> NOT_OFFICIAL = List.of(
            "cover", "커버", "노래방", "karaoke", "reaction", "리액션", "생방송", "방송", "풀영상",
            "맞히기", "맞추기", "퀴즈", "quiz", "다시보기", "직캠", "fancam", "1시간", "1 hour", "playlist", "플레이리스트");

    /** 공식으로 볼 만한 채널 이름 단서 */
    private static final List<String> OFFICIAL_HINTS = List.of(
            "official", "vevo", " - topic", "entertainment", "ent.", "labels", "smtown", "1thek", "원더케이",
            "stone music", "jyp", "yg", "hybe", "bighit", "starship", "kakao", "genie", "mnet", "music", "뮤직", "records", "레코즈");

    public record VideoInfo(String videoId, String title, String channel, boolean embeddable, String verdict, String note) {
    }

    public VideoInfo lookup(String youtubeId) {
        String url = "https://www.youtube.com/oembed?format=json&url="
                + URLEncoder.encode("https://www.youtube.com/watch?v=" + youtubeId, StandardCharsets.UTF_8);
        try {
            HttpResponse<String> res = HTTP.send(HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(5)).GET().build(),
                    HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() == 401 || res.statusCode() == 403) {
                return new VideoInfo(youtubeId, null, null, false, "blocked", "이 영상은 다른 사이트에서 재생(퍼가기)이 막혀 있어 게임에 쓸 수 없어요.");
            }
            if (res.statusCode() == 404 || res.statusCode() == 400) {
                return new VideoInfo(youtubeId, null, null, false, "missing", "영상을 찾을 수 없어요. 비공개거나 지워진 영상일 수 있어요.");
            }
            if (res.statusCode() != 200) throw new IllegalStateException("유튜브에서 영상 정보를 받지 못했어요. 잠시 뒤 다시 해 주세요.");
            JsonNode j = JSON.readTree(res.body());
            String title = j.path("title").asText("");
            String channel = j.path("author_name").asText("");
            return judge(youtubeId, title, channel);
        } catch (java.io.IOException e) {
            throw new IllegalStateException("유튜브에 연결하지 못했어요. 잠시 뒤 다시 해 주세요.");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("유튜브에 연결하지 못했어요.");
        }
    }

    static VideoInfo judge(String id, String title, String channel) {
        String t = title.toLowerCase(Locale.ROOT);
        String c = channel.toLowerCase(Locale.ROOT);
        for (String w : NOT_OFFICIAL) {
            if (t.contains(w) || c.contains(w)) {
                return new VideoInfo(id, title, channel, true, "warn",
                        "제목이나 채널에 '" + w + "'가 있어요. 방송·커버·노래방 영상이면 다른 목소리가 섞이니 공식 뮤직비디오로 바꿔 주세요.");
            }
        }
        boolean mv = t.contains("m/v") || t.contains("mv") || t.contains("music video") || t.contains("뮤직비디오")
                || t.contains("official audio") || t.contains("audio");
        boolean official = OFFICIAL_HINTS.stream().anyMatch(c::contains);
        if (official || mv) {
            return new VideoInfo(id, title, channel, true, "ok", official ? "공식 채널로 보여요." : "뮤직비디오로 보여요. 채널이 가수나 소속사 공식 채널인지 한 번 확인해 주세요.");
        }
        return new VideoInfo(id, title, channel, true, "check", "공식 채널인지 확인해 주세요. 가수·소속사·음원 유통사 채널 영상을 권장해요.");
    }
}
