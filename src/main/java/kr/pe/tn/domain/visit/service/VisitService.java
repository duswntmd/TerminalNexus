package kr.pe.tn.domain.visit.service;

import kr.pe.tn.domain.visit.repository.VisitPageRepository;
import kr.pe.tn.domain.visit.repository.VisitVisitorRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * 방문 통계 (외부 서비스 없이 우리 DB에만 저장)
 * - 방문자: IP·브라우저 정보를 그날 날짜와 함께 서버만 아는 열쇠로 섞은 값으로 구분한다. IP 원본은 어디에도 남기지 않는다.
 *   열쇠는 서버가 켜질 때마다 새로 만들므로, 서버를 다시 켠 날은 같은 사람이 두 번 셀 수 있다.
 * - 날짜는 한국 시간 기준.
 * - 검색엔진 로봇 등은 세지 않는다.
 * - 로그인 없이 부를 수 있으므로 부풀리기는 VisitGuard 가 막는다 (주소별 1분 조회 수, 하루 새 방문자 수, 하루 새 경로 수).
 */
@Service
@RequiredArgsConstructor
public class VisitService {

    static final ZoneId KST = ZoneId.of("Asia/Seoul");
    static final int KEEP_DAYS = 400;

    private static final Pattern PATH_OK = Pattern.compile("^/[A-Za-z0-9_\\-./]{0,119}$");
    private static final Pattern BOT = Pattern.compile(
            "bot|crawl|spider|slurp|bingpreview|facebookexternalhit|headless|lighthouse|pingdom|uptime|curl|wget|python|java/|go-http|okhttp|axios|node-fetch|scrapy|monitor",
            Pattern.CASE_INSENSITIVE);

    private final VisitVisitorRepository visitorRepository;
    private final VisitPageRepository pageRepository;
    private final byte[] secret = newSecret();
    private final VisitGuard guard = new VisitGuard();

    private static byte[] newSecret() {
        byte[] b = new byte[32];
        new SecureRandom().nextBytes(b);
        return b;
    }

    /** 기록할 경로로 다듬기. 기록하지 않을 경로면 null */
    static String normalizePath(String raw) {
        if (raw == null) return null;
        String p = raw.strip();
        int cut = p.indexOf('?');
        if (cut >= 0) p = p.substring(0, cut);
        cut = p.indexOf('#');
        if (cut >= 0) p = p.substring(0, cut);
        if (p.length() > 1 && p.endsWith("/")) p = p.substring(0, p.length() - 1);
        if (!PATH_OK.matcher(p).matches()) return null;
        if (p.equals("/admin") || p.startsWith("/admin/")) return null; // 관리자 화면은 빼기
        return p;
    }

    static boolean isBot(String userAgent) {
        return userAgent == null || userAgent.isBlank() || BOT.matcher(userAgent).find();
    }

    String visitorHash(LocalDate day, String ip, String userAgent) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret, "HmacSHA256"));
            byte[] out = mac.doFinal((day + "|" + ip + "|" + userAgent).getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(out);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    /** 페이지 한 번 열람 기록 */
    @Transactional
    public void record(String rawPath, String ip, String userAgent) {
        String path = normalizePath(rawPath);
        if (path == null || isBot(userAgent)) return;
        LocalDate today = LocalDate.now(KST);
        String addr = ip == null ? "" : ip;
        String ipKey = visitorHash(today, addr, "#ip");
        if (!guard.allowView(ipKey, System.currentTimeMillis() / 60_000, today)) return;
        String hash = visitorHash(today, addr, userAgent);
        if (guard.allowVisitor(ipKey, hash, today)) visitorRepository.addIfNew(today, hash);
        pageRepository.addView(today, guard.pathFor(path, today));
    }

    public record Day(String day, long visitors, long views) {}
    public record Page(String path, long views) {}
    public record Stats(long today, long yesterday, long todayViews, long thisMonth, long lastMonth,
                        long last30Views, List<Day> daily, List<Page> topToday, List<Page> top30) {}

    private static Map<LocalDate, Long> toMap(List<Object[]> rows) {
        Map<LocalDate, Long> m = new HashMap<>();
        for (Object[] r : rows) m.put((LocalDate) r[0], ((Number) r[1]).longValue());
        return m;
    }

    private List<Page> top(LocalDate from, LocalDate to, int n) {
        List<Page> out = new ArrayList<>();
        for (Object[] r : pageRepository.topBetween(from, to, PageRequest.of(0, n))) {
            out.add(new Page((String) r[0], ((Number) r[1]).longValue()));
        }
        return out;
    }

    @Transactional(readOnly = true)
    public Stats stats() {
        LocalDate today = LocalDate.now(KST);
        LocalDate from30 = today.minusDays(29);
        LocalDate monthStart = today.withDayOfMonth(1);
        LocalDate lastMonthStart = monthStart.minusMonths(1);

        Map<LocalDate, Long> visitors = toMap(visitorRepository.dailyFrom(from30));
        Map<LocalDate, Long> views = toMap(pageRepository.dailyFrom(from30));
        List<Day> daily = new ArrayList<>();
        for (LocalDate d = from30; !d.isAfter(today); d = d.plusDays(1)) {
            daily.add(new Day(d.toString(), visitors.getOrDefault(d, 0L), views.getOrDefault(d, 0L)));
        }
        return new Stats(
                visitorRepository.countOn(today),
                visitorRepository.countOn(today.minusDays(1)),
                pageRepository.viewsBetween(today, today),
                visitorRepository.countBetween(monthStart, today),
                visitorRepository.countBetween(lastMonthStart, monthStart.minusDays(1)),
                pageRepository.viewsBetween(from30, today),
                daily,
                top(today, today, 10),
                top(from30, today, 10));
    }

    /** 오래된 기록 정리 (매일 새벽 4시 10분) */
    @Scheduled(cron = "0 10 4 * * *", zone = "Asia/Seoul")
    @Transactional
    public void cleanup() {
        LocalDate before = LocalDate.now(KST).minusDays(KEEP_DAYS);
        visitorRepository.deleteBefore(before);
        pageRepository.deleteBefore(before);
    }
}
