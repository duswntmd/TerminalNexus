package kr.pe.tn.handler;

import kr.pe.tn.domain.common.guard.WriteThrottle;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.Collections;
import java.util.Map;

@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, String>> handleIllegalArgumentException(IllegalArgumentException e) {
        return ResponseEntity.badRequest().body(Collections.singletonMap("message", e.getMessage()));
    }

    /** 글·댓글을 너무 빨리 쓸 때: 429 + Retry-After */
    @ExceptionHandler(WriteThrottle.TooManyWritesException.class)
    public ResponseEntity<Map<String, String>> handleTooManyWrites(WriteThrottle.TooManyWritesException e) {
        return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                .header(HttpHeaders.RETRY_AFTER, String.valueOf(e.getRetryAfterSeconds()))
                .body(Collections.singletonMap("message", e.getMessage()));
    }
}
