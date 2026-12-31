package kr.pe.tn.domain.freeboard.service;

import kr.pe.tn.domain.common.dto.PageRequestDTO;
import kr.pe.tn.domain.common.dto.PageResponseDTO;
import kr.pe.tn.domain.common.guard.WriteThrottle;
import kr.pe.tn.domain.freeboard.dto.FreeBoardDTO;
import kr.pe.tn.domain.freeboard.dto.UploadResultDTO;
import kr.pe.tn.domain.freeboard.entity.FreeBoard;
import kr.pe.tn.domain.freeboard.repository.FreeBoardDislikeRepository;
import kr.pe.tn.domain.freeboard.repository.FreeBoardLikeRepository;
import kr.pe.tn.domain.freeboard.repository.FreeBoardRepository;
import kr.pe.tn.domain.user.entity.UserEntity;
import kr.pe.tn.domain.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.NoSuchElementException;
import java.util.stream.Collectors;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import java.nio.file.Path;
import java.nio.file.Paths;

@Service
@RequiredArgsConstructor
@Transactional
@Slf4j
public class FreeBoardService {

    @Value("${org.zerock.upload.path}")
    private String uploadPath;

    private final FreeBoardRepository freeBoardRepository;
    private final UserRepository userRepository;
    private final WriteThrottle writeThrottle;
    private final FreeBoardLikeRepository freeBoardLikeRepository;
    private final FreeBoardDislikeRepository freeBoardDislikeRepository;
    private final kr.pe.tn.domain.freeboard.repository.FreeBoardCommentRepository commentRepository;
    private final jakarta.persistence.EntityManager em;

    static final int TITLE_MAX = 200;      // free_board.title 길이
    static final int CONTENT_MAX = 20000;  // 본문 (TEXT 열 64KB 안, 한글 기준 여유)

    /** 제목·본문 검증 (앞뒤 공백 제거한 제목을 돌려줌) */
    static String validate(FreeBoardDTO.Request req) {
        String title = req.getTitle() == null ? "" : req.getTitle().strip();
        String content = req.getContent() == null ? "" : req.getContent();
        if (title.isEmpty()) throw new IllegalArgumentException("제목을 입력해 주세요.");
        if (title.length() > TITLE_MAX) throw new IllegalArgumentException("제목은 " + TITLE_MAX + "자까지 쓸 수 있어요.");
        if (content.isBlank()) throw new IllegalArgumentException("내용을 입력해 주세요.");
        if (content.length() > CONTENT_MAX) throw new IllegalArgumentException("내용은 " + CONTENT_MAX + "자까지 쓸 수 있어요.");
        return title;
    }

    /**
     * 첨부 정보는 브라우저가 보내므로 믿지 않는다. 업로드 API 가 만든 모양이고 실제로 있으며 아직 아무 글에도 붙지 않은 파일만 받는다.
     * (남의 파일을 내 글에 붙인 뒤 글을 지우면 그 파일이 지워지고, 폴더 이름에 ../ 를 넣으면 업로드 폴더 밖을 건드린다)
     */
    private void checkFile(kr.pe.tn.domain.freeboard.dto.UploadResultDTO f) {
        boolean shape = attachmentShapeOk(f.getFolderPath(), f.getUuid(), f.getFileName());
        if (!shape || !storedPath(f.getFolderPath(), f.getUuid(), f.getFileName()).toFile().isFile()) {
            throw new IllegalArgumentException("첨부 파일을 찾을 수 없어요. 다시 올려 주세요.");
        }
        long used = em.createQuery("select count(x) from FreeBoardFile x where x.uuid = :u", Long.class).setParameter("u", f.getUuid()).getSingleResult();
        if (used > 0) throw new IllegalArgumentException("이미 다른 글에 붙은 파일이에요.");
    }

    static boolean attachmentShapeOk(String folder, String uuid, String name) {
        return folder != null && folder.matches("\\d{4}/\\d{2}/\\d{2}")
                && uuid != null && uuid.matches("[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}")
                && name != null && !name.isBlank() && name.length() <= 255 && !name.contains("/") && !name.contains("\\") && name.indexOf('\0') < 0;
    }

    private Path storedPath(String folder, String uuid, String name) {
        return Paths.get(uploadPath, folder, uuid + "_" + name);
    }

    /** 글에서 떨어진 첨부의 실제 파일 지우기 (예전에 잘못 저장된 정보는 건너뜀) */
    public void deleteStoredFiles(java.util.Collection<kr.pe.tn.domain.freeboard.entity.FreeBoardFile> files) {
        for (var f : files) {
            if (!attachmentShapeOk(f.getPath(), f.getUuid(), f.getOriginalName())) continue;
            try {
                java.nio.file.Files.deleteIfExists(storedPath(f.getPath(), f.getUuid(), f.getOriginalName()));
                java.nio.file.Files.deleteIfExists(storedPath(f.getPath(), "s_" + f.getUuid(), f.getOriginalName())); // 썸네일
            } catch (Exception e) {
                log.error("Failed to delete file: {}", f.getOriginalName(), e);
            }
        }
    }

    // 등록
    public Long register(FreeBoardDTO.Request requestDTO) {
        String title = validate(requestDTO);
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        writeThrottle.check(username, WriteThrottle.Kind.POST);
        UserEntity user = userRepository.findByUsernameAndIsLockAndIsSocial(username, false, false)
                .or(() -> userRepository.findByUsernameAndIsLock(username, false))
                .orElseThrow(() -> new NoSuchElementException("User not found"));

        FreeBoard freeBoard = FreeBoard.builder()
                .title(title)
                .content(requestDTO.getContent())
                .user(user)
                .build();

        attach(freeBoard, requestDTO);

        return freeBoardRepository.save(freeBoard).getId();
    }

    // 조회
    // 사실 조회수 증가 때문에 Transactional 필요함
    @Transactional
    public FreeBoardDTO.Response read(Long id, jakarta.servlet.http.HttpSession session) {
        FreeBoard freeBoard = freeBoardRepository.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Board not found"));

        // 조회수 증가 (세션 기반 중복 방지)
        String viewedKey = "viewed_board_" + id;
        if (session.getAttribute(viewedKey) == null) {
            freeBoard.increaseViewCount();
            session.setAttribute(viewedKey, true);
            // 세션 유지 시간: 30분 (초 단위)
            session.setMaxInactiveInterval(1800);
        }

        FreeBoardDTO.Response response = FreeBoardDTO.Response.from(freeBoard);
        Long cc = commentRepository.countByBoardId(id);
        response.setCommentCount(cc == null ? 0 : cc.intValue());

        // Check Like & Dislike & 권한 체크
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        if (!username.equals("anonymousUser")) {
            UserEntity user = userRepository.findByUsernameAndIsLock(username, false).orElse(null);
            if (user != null) {
                response.setLiked(freeBoardLikeRepository.existsByUserAndFreeBoard(user, freeBoard));
                response.setDisliked(freeBoardDislikeRepository.existsByUserAndFreeBoard(user, freeBoard));

                // 권한 체크: 작성자이거나 관리자인 경우
                boolean isWriter = freeBoard.getUser().getUsername().equals(username);
                boolean isAdmin = user.getRoleType() == kr.pe.tn.domain.user.entity.UserRoleType.ADMIN;

                response.setCanEdit(isWriter || isAdmin);
                response.setCanDelete(isWriter || isAdmin);
            }
        }

        return response;
    }

    private void attach(FreeBoard freeBoard, FreeBoardDTO.Request req) {
        if (req.getFileDTOs() == null) return;
        if (req.getFileDTOs().size() > 30) throw new IllegalArgumentException("파일은 30개까지 붙일 수 있어요.");
        for (var f : req.getFileDTOs()) {
            checkFile(f);
            freeBoard.addFile(kr.pe.tn.domain.freeboard.entity.FreeBoardFile.builder().uuid(f.getUuid()).originalName(f.getFileName())
                    .path(f.getFolderPath()).type(f.getType()).youtubeUrl(null).freeBoard(freeBoard).build());
        }
    }

    // 수정
    @Transactional
    public Long modify(Long id, FreeBoardDTO.Request requestDTO) {
        FreeBoard freeBoard = freeBoardRepository.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Board not found"));

        // 본인 또는 관리자 확인
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        boolean isOwner = freeBoard.getUser().getUsername().equals(username);
        boolean isAdmin = SecurityContextHolder.getContext().getAuthentication().getAuthorities().stream()
                .anyMatch(auth -> auth.getAuthority().equals("ROLE_ADMIN"));

        if (!isOwner && !isAdmin) {
            throw new AccessDeniedException("작성자 또는 관리자만 수정할 수 있습니다.");
        }

        freeBoard.changeTitle(validate(requestDTO));
        freeBoard.changeContent(requestDTO.getContent());

        // 삭제할 파일 처리
        if (requestDTO.getDeletedFileIds() != null && !requestDTO.getDeletedFileIds().isEmpty()) {
            var gone = freeBoard.getFiles().stream().filter(file -> requestDTO.getDeletedFileIds().contains(file.getUuid())).toList();
            freeBoard.getFiles().removeAll(gone);
            deleteStoredFiles(gone);
        }

        // 새로운 파일 추가
        attach(freeBoard, requestDTO);

        // modDate 수동 업데이트
        freeBoard.updateModifiedDate();

        // 명시적 save()로 DB 반영
        FreeBoard saved = freeBoardRepository.save(freeBoard);

        return saved.getId();
    }

    // 삭제 (Hard Delete - 댓글/파일/좋아요 모두 cascade 삭제)
    @Transactional
    public void remove(Long id) {
        FreeBoard freeBoard = freeBoardRepository.findById(id)
                .orElseThrow(() -> new NoSuchElementException("게시글을 찾을 수 없습니다."));

        // 본인 또는 관리자 확인
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        boolean isOwner = freeBoard.getUser().getUsername().equals(username);
        boolean isAdmin = SecurityContextHolder.getContext().getAuthentication().getAuthorities().stream()
                .anyMatch(auth -> auth.getAuthority().equals("ROLE_ADMIN"));

        if (!isOwner && !isAdmin) {
            throw new AccessDeniedException("작성자 또는 관리자만 삭제할 수 있습니다.");
        }

        // Hard Delete: cascade로 인해 댓글, 파일, 좋아요, 싫어요 모두 자동 삭제
        // 파일의 경우 물리적 파일도 삭제 필요
        deleteStoredFiles(freeBoard.getFiles());

        freeBoardRepository.delete(freeBoard);
    }

    // 목록
    @Transactional(readOnly = true)
    public PageResponseDTO<FreeBoardDTO.Response> list(PageRequestDTO pageRequestDTO) {
        Pageable pageable = pageRequestDTO.getPageable("id");

        Page<FreeBoard> result = freeBoardRepository.search(pageable, pageRequestDTO.getType(),
                pageRequestDTO.getKeyword());

        // 목록에는 본문·첨부가 필요 없다 (첨부를 읽느라 글마다 쿼리가 나가던 것도 없앰)
        List<FreeBoardDTO.Response> dtoList = result.getContent().stream()
                .map(FreeBoardDTO.Response::summary)
                .collect(Collectors.toList());
        if (!dtoList.isEmpty()) {
            java.util.Map<Long, Integer> counts = new java.util.HashMap<>();
            for (Object[] row : commentRepository.countByBoardIds(
                    dtoList.stream().map(FreeBoardDTO.Response::getId).toList())) {
                counts.put((Long) row[0], ((Number) row[1]).intValue());
            }
            dtoList.forEach(d -> d.setCommentCount(counts.getOrDefault(d.getId(), 0)));
        }

        return PageResponseDTO.<FreeBoardDTO.Response>withAll()
                .dtoList(dtoList)
                .total((int) result.getTotalElements())
                .pageRequestDTO(pageRequestDTO)
                .build();
    }

    // 좋아요 토글
    public boolean toggleLike(Long boardId) {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        UserEntity user = userRepository.findByUsernameAndIsLock(username, false)
                .orElseThrow(() -> new NoSuchElementException("User not found or locked"));

        FreeBoard freeBoard = freeBoardRepository.findById(boardId)
                .orElseThrow(() -> new NoSuchElementException("Board not found"));

        if (freeBoardLikeRepository.existsByUserAndFreeBoard(user, freeBoard)) {
            // Cancel Like
            kr.pe.tn.domain.freeboard.entity.FreeBoardLike like = freeBoardLikeRepository
                    .findByUserAndFreeBoard(user, freeBoard)
                    .orElseThrow();
            freeBoardLikeRepository.delete(like);
            freeBoard.updateLikeCount(-1);
            return false;
        } else {
            // Add Like
            kr.pe.tn.domain.freeboard.entity.FreeBoardLike like = kr.pe.tn.domain.freeboard.entity.FreeBoardLike
                    .builder()
                    .user(user)
                    .freeBoard(freeBoard)
                    .build();
            freeBoardLikeRepository.save(like);
            freeBoard.updateLikeCount(1);
            // 좋아요와 싫어요는 동시에 누를 수 없다: 싫어요가 있으면 취소
            freeBoardDislikeRepository.findByUserAndFreeBoard(user, freeBoard).ifPresent(d -> {
                freeBoardDislikeRepository.delete(d);
                freeBoard.updateDislikeCount(-1);
            });
            return true;
        }
    }

    // 싫어요 토글
    public boolean toggleDislike(Long boardId) {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        UserEntity user = userRepository.findByUsernameAndIsLock(username, false)
                .orElseThrow(() -> new NoSuchElementException("User not found or locked"));

        FreeBoard freeBoard = freeBoardRepository.findById(boardId)
                .orElseThrow(() -> new NoSuchElementException("Board not found"));

        if (freeBoardDislikeRepository.existsByUserAndFreeBoard(user, freeBoard)) {
            // Cancel Dislike
            kr.pe.tn.domain.freeboard.entity.FreeBoardDislike dislike = freeBoardDislikeRepository
                    .findByUserAndFreeBoard(user, freeBoard)
                    .orElseThrow();
            freeBoardDislikeRepository.delete(dislike);
            freeBoard.updateDislikeCount(-1);
            return false;
        } else {
            // Add Dislike
            kr.pe.tn.domain.freeboard.entity.FreeBoardDislike dislike = kr.pe.tn.domain.freeboard.entity.FreeBoardDislike
                    .builder()
                    .user(user)
                    .freeBoard(freeBoard)
                    .build();
            freeBoardDislikeRepository.save(dislike);
            freeBoard.updateDislikeCount(1);
            freeBoardLikeRepository.findByUserAndFreeBoard(user, freeBoard).ifPresent(l -> {
                freeBoardLikeRepository.delete(l);
                freeBoard.updateLikeCount(-1);
            });
            return true;
        }
    }
}
