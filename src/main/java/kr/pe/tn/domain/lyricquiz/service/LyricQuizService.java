package kr.pe.tn.domain.lyricquiz.service;

import kr.pe.tn.domain.lyricquiz.entity.LyricQuizEntity;
import kr.pe.tn.domain.lyricquiz.repository.LyricQuizRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.NoSuchElementException;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ThreadLocalRandom;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 노래 가사 맞히기.
 * 게임용 응답에는 정답과 곡 정보를 넣지 않고(보기만 섞어서), 고른 뒤 check로 정답을 알려 준다.
 */
@Service
public class LyricQuizService {

    public static final int MAX_ROUNDS = 20;
    public static final int MAX_CLIP_SEC = 60;
    private static final Pattern YOUTUBE_ID = Pattern.compile("^[A-Za-z0-9_-]{11}$");
    /** 대괄호 한 쌍: 앞, [정답], 뒤 */
    private static final Pattern BLANK = Pattern.compile("^([^\\[\\]]*)\\[([^\\[\\]]+)]([^\\[\\]]*)$");

    private final LyricQuizRepository repository;

    public LyricQuizService(LyricQuizRepository repository) {
        this.repository = repository;
    }

    // ---------- 게임 ----------

    /** 화면에 주는 문제: 빈칸 앞뒤 가사, 섞인 보기 5개, 재생 구간. 정답·곡 이름은 없음 */
    public record Round(Long id, String youtubeId, int startSec, int endSec, String before, String after, List<String> choices) {
    }

    public record CheckResult(boolean correct, String answer, String title, String artist, String lyric) {
    }

    @Transactional(readOnly = true)
    public List<Round> play(int count) {
        List<LyricQuizEntity> all = new ArrayList<>(repository.findByEnabledTrue());
        Collections.shuffle(all, ThreadLocalRandom.current());
        int n = Math.max(1, Math.min(count, MAX_ROUNDS));
        List<Round> rounds = new ArrayList<>();
        for (LyricQuizEntity q : all.subList(0, Math.min(n, all.size()))) {
            Matcher m = BLANK.matcher(q.getLyric());
            if (!m.matches()) continue; // 저장할 때 검사하지만 혹시 깨진 문제는 건너뜀
            List<String> choices = new ArrayList<>(splitWrong(q.getWrongChoices()));
            choices.add(m.group(2).trim());
            Collections.shuffle(choices, ThreadLocalRandom.current());
            rounds.add(new Round(q.getId(), q.getYoutubeId(), q.getStartSec(), q.getEndSec(), m.group(1), m.group(3), choices));
        }
        return rounds;
    }

    /** 여럿이 하기용: 서버가 정답까지 쥐고 있는 문제 (화면에는 round만 보냄) */
    public record Question(Round round, String answer, String title, String artist) {
    }

    @Transactional(readOnly = true)
    public List<Question> draw(int count) {
        List<Round> rounds = play(count);
        List<Question> out = new ArrayList<>();
        for (Round r : rounds) {
            CheckResult c = check(r.id(), null);
            out.add(new Question(r, c.answer(), c.title(), c.artist()));
        }
        return out;
    }

    @Transactional(readOnly = true)
    public CheckResult check(Long id, String choice) {
        LyricQuizEntity q = repository.findById(id)
                .filter(LyricQuizEntity::isEnabled)
                .orElseThrow(() -> new NoSuchElementException("문제를 찾을 수 없습니다."));
        Matcher m = BLANK.matcher(q.getLyric());
        String answer = m.matches() ? m.group(2).trim() : "";
        boolean correct = choice != null && choice.trim().equals(answer);
        String full = m.matches() ? m.group(1) + answer + m.group(3) : q.getLyric();
        return new CheckResult(correct, answer, q.getTitle(), q.getArtist(), full);
    }

    // ---------- 관리자 ----------

    public record Form(String youtube, Integer startSec, Integer endSec, String title, String artist,
                       String lyric, List<String> wrongChoices, Boolean enabled, String channel) {
    }

    public record AdminItem(Long id, String youtubeId, int startSec, int endSec, String title, String artist,
                            String lyric, List<String> wrongChoices, boolean enabled, String channel) {
        static AdminItem of(LyricQuizEntity e) {
            return new AdminItem(e.getId(), e.getYoutubeId(), e.getStartSec(), e.getEndSec(), e.getTitle(), e.getArtist(),
                    e.getLyric(), splitWrong(e.getWrongChoices()), e.isEnabled(), e.getChannel());
        }
    }

    @Transactional(readOnly = true)
    public List<AdminItem> list() {
        return repository.findAllByOrderByIdDesc().stream().map(AdminItem::of).toList();
    }

    @Transactional
    public AdminItem create(Form f) {
        Valid v = validate(f);
        return AdminItem.of(repository.save(new LyricQuizEntity(v.youtubeId, v.start, v.end, v.title, v.artist, v.lyric, v.wrong, v.enabled, v.channel)));
    }

    @Transactional
    public AdminItem update(Long id, Form f) {
        LyricQuizEntity e = repository.findById(id)
                .orElseThrow(() -> new NoSuchElementException("문제를 찾을 수 없습니다."));
        Valid v = validate(f);
        e.update(v.youtubeId, v.start, v.end, v.title, v.artist, v.lyric, v.wrong, v.enabled, v.channel);
        return AdminItem.of(e);
    }

    @Transactional
    public void delete(Long id) {
        if (!repository.existsById(id)) throw new NoSuchElementException("문제를 찾을 수 없습니다.");
        repository.deleteById(id);
    }

    private record Valid(String youtubeId, int start, int end, String title, String artist, String lyric, String wrong, boolean enabled, String channel) {
    }

    private static Valid validate(Form f) {
        if (f == null) throw bad("내용이 비어 있습니다.");
        String id = youtubeIdOf(f.youtube());
        if (id == null) throw bad("유튜브 주소나 영상 ID(11자)를 확인해 주세요.");
        if (f.startSec() == null || f.endSec() == null || f.startSec() < 0 || f.endSec() <= f.startSec())
            throw bad("재생 구간은 시작 초 < 끝 초여야 합니다.");
        if (f.endSec() - f.startSec() > MAX_CLIP_SEC) throw bad("재생 구간은 " + MAX_CLIP_SEC + "초 이하로 잡아 주세요.");
        String title = text(f.title(), "곡 제목", 100);
        String artist = text(f.artist(), "가수", 100);
        String lyric = text(f.lyric(), "가사", 300);
        Matcher m = BLANK.matcher(lyric);
        if (!m.matches()) throw bad("가사에 빈칸이 될 정답을 대괄호로 한 번만 감싸 주세요. 예: 어제보다 [오늘] 더");
        String answer = m.group(2).trim();
        if (answer.isEmpty() || answer.length() > 40) throw bad("정답(대괄호 안)은 1~40자로 입력해 주세요.");
        List<String> wrong = f.wrongChoices() == null ? List.of() : f.wrongChoices().stream().map(s -> s == null ? "" : s.trim()).toList();
        if (wrong.size() != 4 || wrong.stream().anyMatch(s -> s.isEmpty() || s.length() > 40 || s.contains("\n")))
            throw bad("오답 보기 4개를 모두 1~40자로 입력해 주세요.");
        Set<String> seen = new HashSet<>(wrong);
        seen.add(answer);
        if (seen.size() != 5) throw bad("보기 5개(정답 포함)가 서로 달라야 합니다.");
        return new Valid(id, f.startSec(), f.endSec(), title, artist, lyric, String.join("\n", wrong), f.enabled() == null || f.enabled(), channelOf(f.channel()));
    }

    private static String channelOf(String s) {
        String t = s == null ? "" : s.trim();
        return t.isEmpty() ? null : t.substring(0, Math.min(t.length(), 100));
    }

    /** 영상 ID 또는 youtube.com/watch?v=, youtu.be/, /embed/, /shorts/ 주소에서 ID를 뽑는다 */
    public static String youtubeIdOf(String s) {
        if (s == null) return null;
        s = s.trim();
        if (YOUTUBE_ID.matcher(s).matches()) return s;
        Matcher m = Pattern.compile("(?:[?&]v=|youtu\\.be/|/embed/|/shorts/|/live/)([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])").matcher(s);
        if (!s.matches("^https?://(www\\.|m\\.|music\\.)?(youtube\\.com|youtu\\.be|youtube-nocookie\\.com)/.*")) return null;
        return m.find() ? m.group(1) : null;
    }

    private static String text(String s, String name, int max) {
        String t = s == null ? "" : s.trim();
        if (t.isEmpty() || t.length() > max) throw bad(name + "은(는) 1~" + max + "자로 입력해 주세요.");
        return t;
    }

    private static List<String> splitWrong(String s) {
        return s == null || s.isEmpty() ? List.of() : List.of(s.split("\n"));
    }

    private static IllegalArgumentException bad(String msg) {
        return new IllegalArgumentException(msg);
    }
}
