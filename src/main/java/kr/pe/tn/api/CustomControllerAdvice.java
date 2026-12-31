package kr.pe.tn.api;

import kr.pe.tn.domain.common.guard.WriteThrottle;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;
import java.util.NoSuchElementException;

/**
 * 컨트롤러 예외를 한곳에서 응답으로 바꾼다. (예전에는 처리기가 두 클래스로 나뉘어 어느 쪽이 먼저 잡을지 정해지지 않았다)
 * 500 응답에는 예외 메시지를 싣지 않는다: SQL 오류·클래스 이름 같은 내부 정보가 밖으로 나가지 않게.
 */
@RestControllerAdvice
public class CustomControllerAdvice {

    private static final Logger log = LoggerFactory.getLogger(CustomControllerAdvice.class);

    private static ResponseEntity<Map<String, String>> body(HttpStatus status, String message) {
        return ResponseEntity.status(status).body(Map.of("message", message == null ? status.getReasonPhrase() : message));
    }

    /** 권한 없음 (403) — 스프링 시큐리티 것과 파일 API 것 둘 다 */
    @ExceptionHandler({ org.springframework.security.access.AccessDeniedException.class, java.nio.file.AccessDeniedException.class })
    public ResponseEntity<Map<String, String>> handleAccessDenied(Exception ex) {
        return body(HttpStatus.FORBIDDEN, "접근 권한이 없습니다.");
    }

    /** 토큰은 맞지만 잠겼거나 탈퇴한 회원 (401) — 화면이 로그아웃 처리하도록 */
    @ExceptionHandler(org.springframework.security.core.AuthenticationException.class)
    public ResponseEntity<Map<String, String>> handleAuthentication(org.springframework.security.core.AuthenticationException ex) {
        return body(HttpStatus.UNAUTHORIZED, "로그인할 수 없는 계정입니다.");
    }

    /** 리소스 없음 (404) */
    @ExceptionHandler(NoSuchElementException.class)
    public ResponseEntity<Map<String, String>> handleNoSuchElement(NoSuchElementException ex) {
        return body(HttpStatus.NOT_FOUND, ex.getMessage());
    }

    /** 비즈니스 규칙 위반 (400) - 금액 불일치, 중복 결제 등 */
    @ExceptionHandler(IllegalStateException.class)
    public ResponseEntity<Map<String, String>> handleIllegalState(IllegalStateException ex) {
        return body(HttpStatus.BAD_REQUEST, ex.getMessage());
    }

    /** 잘못된 입력값 (400) */
    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, String>> handleIllegalArgument(IllegalArgumentException ex) {
        return body(HttpStatus.BAD_REQUEST, ex.getMessage());
    }

    /** @Valid 검사 실패 (400) — 첫 항목의 안내 문구 */
    @ExceptionHandler(org.springframework.web.bind.MethodArgumentNotValidException.class)
    public ResponseEntity<Map<String, String>> handleInvalid(org.springframework.web.bind.MethodArgumentNotValidException ex) {
        var fe = ex.getBindingResult().getFieldError();
        return body(HttpStatus.BAD_REQUEST, fe != null && fe.getDefaultMessage() != null ? fe.getField() + ": " + fe.getDefaultMessage() : "입력값을 확인해 주세요.");
    }

    /** 주소나 물음표 뒤 값의 형식이 틀림 (400) — 번호 자리에 글자를 넣은 경우 등 */
    @ExceptionHandler(org.springframework.beans.TypeMismatchException.class)
    public ResponseEntity<Map<String, String>> handleTypeMismatch(org.springframework.beans.TypeMismatchException ex) {
        return body(HttpStatus.BAD_REQUEST, "주소가 잘못되었습니다.");
    }

    /** 본문이 JSON 이 아니거나 형식이 틀림 (400) */
    @ExceptionHandler(org.springframework.http.converter.HttpMessageNotReadableException.class)
    public ResponseEntity<Map<String, String>> handleUnreadable(org.springframework.http.converter.HttpMessageNotReadableException ex) {
        return body(HttpStatus.BAD_REQUEST, "요청 형식이 잘못되었습니다.");
    }

    /** 글·댓글을 너무 빨리 쓸 때 (429 + Retry-After) */
    @ExceptionHandler(WriteThrottle.TooManyWritesException.class)
    public ResponseEntity<Map<String, String>> handleTooManyWrites(WriteThrottle.TooManyWritesException ex) {
        return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                .header(HttpHeaders.RETRY_AFTER, String.valueOf(ex.getRetryAfterSeconds()))
                .body(Map.of("message", ex.getMessage()));
    }

    /** 업로드 크기 초과 (413) */
    @ExceptionHandler(org.springframework.web.multipart.MaxUploadSizeExceededException.class)
    public ResponseEntity<Map<String, String>> handleTooLarge(org.springframework.web.multipart.MaxUploadSizeExceededException ex) {
        return body(HttpStatus.PAYLOAD_TOO_LARGE, "파일이 너무 큽니다.");
    }

    /** 코드에서 상태를 직접 정한 경우 그 상태를 그대로 */
    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Map<String, String>> handleResponseStatus(ResponseStatusException ex) {
        HttpStatus status = HttpStatus.resolve(ex.getStatusCode().value());
        return body(status == null ? HttpStatus.INTERNAL_SERVER_ERROR : status, ex.getReason());
    }

    /** 그 외 서버 오류 (500) — 내용은 로그에만 */
    @ExceptionHandler(RuntimeException.class)
    public ResponseEntity<Map<String, String>> handleRuntime(RuntimeException ex) {
        log.error("처리하지 못한 오류", ex);
        return body(HttpStatus.INTERNAL_SERVER_ERROR, "서버 오류가 발생했습니다. 잠시 뒤 다시 시도해 주세요.");
    }
}
