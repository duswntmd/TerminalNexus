package kr.pe.tn.api;

import kr.pe.tn.domain.common.guard.WriteThrottle;
import kr.pe.tn.domain.freeboard.dto.UploadResultDTO;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.MediaTypeFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.File;
import java.io.IOException;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.security.Principal;
import java.time.Duration;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

@Slf4j
@RestController
@RequestMapping("/api")
public class UploadController {

    @Value("${org.zerock.upload.path}") // application.properties check needed
    private String uploadPath;

    private final WriteThrottle writeThrottle;

    public UploadController(WriteThrottle writeThrottle) {
        this.writeThrottle = writeThrottle;
    }

    /** 한 번에 올릴 수 있는 파일 수 */
    static final int MAX_FILES = 10;
    /** 올린 뒤에도 이만큼은 비어 있어야 함 (서버 디스크가 차서 DB·로그까지 멈추지 않게) */
    static final long MIN_FREE_BYTES = 2L * 1024 * 1024 * 1024;

    /** 남은 공간 - 올릴 크기 가 최소 여유보다 작으면 거절 (테스트용으로 분리) */
    static boolean enoughSpace(long usable, long incoming) {
        return usable - incoming >= MIN_FREE_BYTES;
    }

    // 업로드 허용 확장자 (html/svg/js 등 브라우저에서 실행 가능한 파일 차단)
    private static final Set<String> ALLOWED_EXTENSIONS = Set.of(
            "jpg", "jpeg", "png", "gif", "bmp", "webp",
            "mp4", "avi", "mov", "mkv", "webm",
            "txt", "pdf", "zip", "7z", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "hwp", "csv", "mp3");

    // 브라우저에서 바로 보여줘도 되는 타입 (그 외는 다운로드로 강제)
    private static final Set<String> INLINE_EXTENSIONS = Set.of(
            "jpg", "jpeg", "png", "gif", "bmp", "webp", "mp4", "webm", "mov", "mp3");

    private static String extensionOf(String name) {
        int dot = name.lastIndexOf('.');
        return dot < 0 ? "" : name.substring(dot + 1).toLowerCase(Locale.ROOT);
    }

    // 업로드 폴더 밖을 가리키는 경로(../ 등)는 null 반환
    private File resolveInUploadPath(String fileName) throws IOException {
        if (fileName == null || fileName.isBlank()) {
            return null;
        }
        String srcFileName = URLDecoder.decode(fileName, StandardCharsets.UTF_8);
        Path base = Paths.get(uploadPath).toAbsolutePath().normalize();
        Path target = base.resolve(srcFileName).normalize();
        if (!target.startsWith(base)) {
            return null;
        }
        return target.toFile();
    }

    @PostMapping("/uploadAjax")
    public ResponseEntity<List<UploadResultDTO>> uploadFile(MultipartFile[] uploadFiles, Principal principal) {
        if (principal == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "로그인이 필요합니다.");
        }
        if (uploadFiles == null || uploadFiles.length == 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "올릴 파일이 없습니다.");
        }
        if (uploadFiles.length > MAX_FILES) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "파일은 한 번에 " + MAX_FILES + "개까지 올릴 수 있어요.");
        }
        writeThrottle.check(principal.getName(), WriteThrottle.Kind.UPLOAD);
        long incoming = 0;
        for (MultipartFile f : uploadFiles) incoming += f.getSize();
        try {
            Path base = Paths.get(uploadPath);
            Files.createDirectories(base);
            if (!enoughSpace(Files.getFileStore(base).getUsableSpace(), incoming)) {
                log.warn("업로드 거절: 서버 여유 공간 부족 ({} bytes 요청)", incoming);
                throw new ResponseStatusException(HttpStatus.INSUFFICIENT_STORAGE, "서버 저장 공간이 부족해 지금은 올릴 수 없어요. 관리자에게 알려 주세요.");
            }
        } catch (IOException e) {
            log.warn("업로드 폴더 공간 확인 실패", e);
        }

        List<UploadResultDTO> resultDTOList = new ArrayList<>();

        for (MultipartFile uploadFile : uploadFiles) {

            if (uploadFile.isEmpty()) {
                continue;
            }

            String originalName = uploadFile.getOriginalFilename();
            // NPE Check
            if (originalName == null || originalName.trim().isEmpty()) {
                originalName = "unknown_" + UUID.randomUUID().toString();
            }

            String fileName = originalName.substring(originalName.lastIndexOf("\\") + 1);
            fileName = fileName.substring(fileName.lastIndexOf("/") + 1);

            if (!ALLOWED_EXTENSIONS.contains(extensionOf(fileName))) {
                return new ResponseEntity<>(HttpStatus.UNSUPPORTED_MEDIA_TYPE);
            }

            String folderPath = makeFolder();
            String uuid = UUID.randomUUID().toString();
            log.info("업로드: {} ({} bytes)", fileName, uploadFile.getSize());

            String saveName = uploadPath + File.separator + folderPath + File.separator + uuid + "_" + fileName;
            Path savePath = Paths.get(saveName);

            try {
                uploadFile.transferTo(savePath); // Save file

                String contentType = uploadFile.getContentType();
                if (contentType == null) {
                    try {
                        contentType = Files.probeContentType(savePath);
                    } catch (IOException e) {
                        log.debug("파일 형식 확인 실패: {}", fileName);
                    }
                }

                String type = "FILE";
                String lowerOriginalName = originalName.toLowerCase();

                if (contentType != null && contentType.startsWith("image")) {
                    type = "IMAGE";
                } else if ((contentType != null && contentType.startsWith("video")) ||
                        (lowerOriginalName.endsWith(".mp4") || lowerOriginalName.endsWith(".avi")
                                || lowerOriginalName.endsWith(".mov") || lowerOriginalName.endsWith(".mkv")
                                || lowerOriginalName.endsWith(".webm"))) {
                    type = "VIDEO";
                } else if (lowerOriginalName.endsWith(".jpg") || lowerOriginalName.endsWith(".jpeg")
                        || lowerOriginalName.endsWith(".png") || lowerOriginalName.endsWith(".gif")
                        || lowerOriginalName.endsWith(".bmp")) {
                    type = "IMAGE";
                }

                resultDTOList.add(new UploadResultDTO(fileName, uuid, folderPath, type));

            } catch (IOException e) {
                log.warn("업로드 저장 실패: {}", fileName, e);
                return new ResponseEntity<>(HttpStatus.INTERNAL_SERVER_ERROR);
            }
        }
        return new ResponseEntity<>(resultDTOList, HttpStatus.OK);
    }

    private String makeFolder() {
        String str = LocalDate.now().format(DateTimeFormatter.ofPattern("yyyy/MM/dd"));
        String folderPath = str.replace("//", File.separator);
        File uploadPathFolder = new File(uploadPath, folderPath);

        if (!uploadPathFolder.exists()) {
            uploadPathFolder.mkdirs();
        }
        return folderPath;
    }

    /**
     * 파일 보기 (이미지·영상은 화면에, 그 외는 내려받기로)
     * 파일을 통째로 메모리에 올리지 않고 흘려보낸다. Range 요청(영상 넘기기)은 Spring이 206으로 처리한다.
     */
    @GetMapping("/display")
    public ResponseEntity<Resource> getFile(String fileName) {
        File file = safeFile(fileName);
        if (file == null) {
            return ResponseEntity.notFound().build();
        }
        String ext = extensionOf(file.getName());
        MediaType type = MediaType.APPLICATION_OCTET_STREAM;
        if (INLINE_EXTENSIONS.contains(ext)) {
            type = MediaTypeFactory.getMediaType(file.getName()).orElse(MediaType.APPLICATION_OCTET_STREAM);
        }
        ResponseEntity.BodyBuilder res = ResponseEntity.ok()
                .contentType(type)
                .header("X-Content-Type-Options", "nosniff")
                .header("Content-Security-Policy", "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; sandbox")
                .header(HttpHeaders.ACCEPT_RANGES, "bytes")
                .cacheControl(CacheControl.maxAge(Duration.ofDays(7)).cachePrivate());
        if (type.equals(MediaType.APPLICATION_OCTET_STREAM)) {
            res.header(HttpHeaders.CONTENT_DISPOSITION, attachment(file).toString());
        }
        return res.body(new FileSystemResource(file));
    }

    @GetMapping("/download")
    public ResponseEntity<Resource> download(String fileName) {
        File file = safeFile(fileName);
        if (file == null) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .header("X-Content-Type-Options", "nosniff")
                .header(HttpHeaders.CONTENT_DISPOSITION, attachment(file).toString())
                .body(new FileSystemResource(file));
    }

    /** 업로드 폴더 안의 실제 파일만 (없거나 폴더 밖이면 null) */
    private File safeFile(String fileName) {
        try {
            File file = resolveInUploadPath(fileName);
            return file != null && file.isFile() ? file : null;
        } catch (IOException | IllegalArgumentException e) {
            return null;
        }
    }

    /** 저장 이름은 "uuid_원래이름" 이므로 원래 이름으로 내려받게 한다 */
    private static ContentDisposition attachment(File file) {
        String originName = file.getName().substring(file.getName().indexOf('_') + 1);
        return ContentDisposition.attachment().filename(originName, StandardCharsets.UTF_8).build();
    }
}
