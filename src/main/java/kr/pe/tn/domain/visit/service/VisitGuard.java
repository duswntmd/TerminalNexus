package kr.pe.tn.domain.visit.service;

import java.time.LocalDate;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

/**
 * 방문 기록 부풀리기 막기 (POST /api/visit 은 로그인 없이 부를 수 있으므로)
 * - 한 접속 주소에서 1분에 셀 조회 수를 제한한다.
 * - 브라우저 정보(User-Agent)를 바꿔 가며 방문자를 늘리는 것을 막으려고, 한 주소에서 하루에 새로 셀 방문자 수를 제한한다.
 * - 아무 경로나 보내 표가 끝없이 커지지 않게, 하루에 새로 기록할 서로 다른 경로 수를 제한하고 넘치면 OTHER 한 줄에 모은다.
 * 주소는 VisitService 가 서버만 아는 열쇠로 섞은 값(ipKey)으로만 받는다. 날짜가 바뀌면 모두 비운다.
 */
final class VisitGuard {

    static final int VIEWS_PER_MIN = 60;
    static final int VISITORS_PER_IP_DAY = 4;
    static final int PATHS_PER_DAY = 3000;
    static final int MAX_KEYS = 50_000;
    static final String OTHER = "/_other";

    private LocalDate day;
    private final Map<String, long[]> minute = new HashMap<>();   // ipKey -> [분, 그 분의 조회 수]
    private final Map<String, Integer> newVisitors = new HashMap<>(); // ipKey -> 오늘 새로 센 방문자 수
    private final Set<String> visitors = new HashSet<>();
    private final Set<String> paths = new HashSet<>();

    private void roll(LocalDate today) {
        if (today.equals(day)) return;
        day = today;
        minute.clear();
        newVisitors.clear();
        visitors.clear();
        paths.clear();
    }

    /** 이 조회를 셀지. 1분에 VIEWS_PER_MIN 번을 넘으면 false */
    synchronized boolean allowView(String ipKey, long epochMinute, LocalDate today) {
        roll(today);
        if (minute.size() > MAX_KEYS) minute.clear();
        long[] w = minute.computeIfAbsent(ipKey, k -> new long[] {epochMinute, 0});
        if (w[0] != epochMinute) { w[0] = epochMinute; w[1] = 0; }
        return ++w[1] <= VIEWS_PER_MIN;
    }

    /** 이 방문자를 셀지. 이미 센 사람은 true, 새 사람은 그 주소에서 오늘 VISITORS_PER_IP_DAY 명까지만 */
    synchronized boolean allowVisitor(String ipKey, String visitorHash, LocalDate today) {
        roll(today);
        if (visitors.contains(visitorHash)) return true;
        if (visitors.size() > MAX_KEYS) return false;
        int n = newVisitors.getOrDefault(ipKey, 0);
        if (n >= VISITORS_PER_IP_DAY) return false;
        newVisitors.put(ipKey, n + 1);
        visitors.add(visitorHash);
        return true;
    }

    /** 기록할 경로. 오늘 처음 보는 경로가 PATHS_PER_DAY 개를 넘으면 OTHER */
    synchronized String pathFor(String path, LocalDate today) {
        roll(today);
        if (paths.contains(path)) return path;
        if (paths.size() >= PATHS_PER_DAY) return OTHER;
        paths.add(path);
        return path;
    }
}
