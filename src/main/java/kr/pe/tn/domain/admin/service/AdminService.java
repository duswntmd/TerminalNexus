package kr.pe.tn.domain.admin.service;

import kr.pe.tn.domain.admin.entity.SiteNoticeEntity;
import kr.pe.tn.domain.admin.repository.SiteNoticeRepository;
import kr.pe.tn.domain.chess.service.ChessRoomService;
import kr.pe.tn.domain.freeboard.entity.FreeBoardComment;
import kr.pe.tn.domain.freeboard.repository.FreeBoardCommentRepository;
import kr.pe.tn.domain.gostop.service.GostopRoomService;
import kr.pe.tn.domain.janggi.service.JanggiRoomService;
import kr.pe.tn.domain.omok.service.OmokRoomService;
import kr.pe.tn.domain.reversi.service.ReversiRoomService;
import kr.pe.tn.domain.seotda.service.SeotdaRoomService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.messaging.simp.user.SimpUserRegistry;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.sql.DataSource;
import java.io.File;
import java.lang.management.ManagementFactory;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;

/** 관리자 대시보드: 서버 상태, 접속·게임방 현황, 최근 댓글, 공지 */
@Service
@RequiredArgsConstructor
public class AdminService {

    private static final Path PI_TEMP = Path.of("/sys/class/thermal/thermal_zone0/temp");

    private final DataSource dataSource;
    private final SimpUserRegistry simpUserRegistry;
    private final FreeBoardCommentRepository commentRepository;
    private final SiteNoticeRepository noticeRepository;
    private final OmokRoomService omokRooms;
    private final ReversiRoomService reversiRooms;
    private final ChessRoomService chessRooms;
    private final JanggiRoomService janggiRooms;
    private final SeotdaRoomService seotdaRooms;
    private final GostopRoomService gostopRooms;

    public record Rooms(String game, int rooms, long playing) {}

    private static <T> Rooms rooms(String game, List<T> list, Function<T, String> status) {
        return new Rooms(game, list.size(), list.stream().filter(r -> "PLAYING".equals(status.apply(r))).count());
    }

    /** 서버 상태 (라즈베리파이 온도는 읽을 수 있을 때만) */
    public Map<String, Object> system() {
        Map<String, Object> m = new LinkedHashMap<>();
        Runtime rt = Runtime.getRuntime();
        m.put("uptimeSec", ManagementFactory.getRuntimeMXBean().getUptime() / 1000);
        m.put("java", System.getProperty("java.version"));
        m.put("processors", rt.availableProcessors());
        m.put("heapUsed", rt.totalMemory() - rt.freeMemory());
        m.put("heapMax", rt.maxMemory());
        var os = ManagementFactory.getOperatingSystemMXBean();
        m.put("loadAvg", os.getSystemLoadAverage());
        if (os instanceof com.sun.management.OperatingSystemMXBean sun) {
            m.put("cpu", sun.getCpuLoad());
            m.put("processCpu", sun.getProcessCpuLoad());
            m.put("memTotal", sun.getTotalMemorySize());
            m.put("memFree", sun.getFreeMemorySize());
        }
        File root = new File("/");
        m.put("diskTotal", root.getTotalSpace());
        m.put("diskFree", root.getUsableSpace());
        m.put("tempC", readTemp());
        m.put("dbOk", dbOk());
        m.put("wsUsers", simpUserRegistry.getUserCount());
        m.put("serverTime", System.currentTimeMillis());
        m.put("rooms", List.of(
                rooms("오목", omokRooms.getAllRooms(), r -> r.getStatus()),
                rooms("리버시", reversiRooms.getAllRooms(), r -> r.getStatus()),
                rooms("체스", chessRooms.getAllRooms(), r -> r.getStatus()),
                rooms("장기", janggiRooms.getAllRooms(), r -> r.getStatus()),
                rooms("섯다", seotdaRooms.getAllRooms(), r -> r.getStatus()),
                rooms("맞고", gostopRooms.getAllRooms(), r -> r.getStatus())));
        return m;
    }

    private static Double readTemp() {
        try {
            if (!Files.isReadable(PI_TEMP)) return null;
            return Integer.parseInt(Files.readString(PI_TEMP).strip()) / 1000.0;
        } catch (Exception e) {
            return null;
        }
    }

    private boolean dbOk() {
        try (Connection c = dataSource.getConnection()) {
            return c.isValid(2);
        } catch (Exception e) {
            return false;
        }
    }

    public record RecentComment(Long id, Long boardId, String boardTitle, String writer, String comment,
                                boolean deleted, boolean reply, LocalDateTime regDate) {}

    /** 최근 댓글 (게시판 관리용) */
    @Transactional(readOnly = true)
    public List<RecentComment> recentComments(int size) {
        List<RecentComment> out = new ArrayList<>();
        for (FreeBoardComment c : commentRepository.findAll(PageRequest.of(0, size, Sort.by(Sort.Direction.DESC, "id")))) {
            String text = c.getComment() == null ? "" : c.getComment();
            out.add(new RecentComment(c.getId(), c.getFreeBoard().getId(), c.getFreeBoard().getTitle(),
                    c.getUser().getNickname(), text.length() > 120 ? text.substring(0, 120) + "…" : text,
                    Boolean.TRUE.equals(c.getIsDeleted()), c.getParent() != null, c.getRegDate()));
        }
        return out;
    }

    public record Notice(String message, String level, boolean active, LocalDateTime updatedAt) {}

    @Transactional(readOnly = true)
    public Notice notice() {
        SiteNoticeEntity n = noticeRepository.findById(SiteNoticeEntity.ID).orElseGet(SiteNoticeEntity::empty);
        return new Notice(n.getMessage(), n.getLevel(), n.isActive(), n.getUpdatedAt());
    }

    @Transactional
    public Notice saveNotice(String message, String level, boolean active) {
        String text = message == null ? "" : message.strip();
        if (text.length() > 300) throw new IllegalArgumentException("공지는 300자까지 쓸 수 있어요.");
        if (active && text.isEmpty()) throw new IllegalArgumentException("공지 내용을 입력해 주세요.");
        String lv = "warn".equals(level) ? "warn" : "info";
        SiteNoticeEntity n = noticeRepository.findById(SiteNoticeEntity.ID).orElseGet(SiteNoticeEntity::empty);
        n.update(text, lv, active);
        noticeRepository.save(n);
        return notice();
    }
}
