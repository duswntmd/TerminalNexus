package kr.pe.tn.api;

import kr.pe.tn.domain.fruit.dto.FruitDTO;
import kr.pe.tn.domain.fruit.entity.Fruit;
import kr.pe.tn.domain.fruit.service.FruitRAGService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * 과일 효능 RAG API 컨트롤러
 * 
 * 엔드포인트:
 * - POST /api/fruits/ask : RAG 기반 질문 답변
 * - GET /api/fruits : 모든 과일 목록 조회
 * - POST /api/fruits : 과일 정보 추가 (관리자용)
 */
@RestController
@RequestMapping("/api/fruits")
@RequiredArgsConstructor
public class FruitController {

    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(FruitController.class);
    private final FruitRAGService fruitRAGService;

    // Gemini 무료 사용량을 한 사람이 다 쓰지 않게: 질문 길이와 1인 하루 횟수 제한 (서버 재시작 시 초기화)
    static final int MAX_QUESTION_LENGTH = 200;
    static final int DAILY_LIMIT = 30;
    private static final ZoneId KST = ZoneId.of("Asia/Seoul");
    private final Map<String, AtomicInteger> askCounts = new ConcurrentHashMap<>();
    private volatile LocalDate askCountDay = LocalDate.now(KST);

    /**
     * RAG 기반 질문 답변 API
     * 
     * 예시 요청:
     * POST /api/fruits/ask
     * {
     * "question": "비타민C가 많은 과일은 무엇인가요?"
     * }
     * 
     * 예시 응답:
     * {
     * "question": "비타민C가 많은 과일은 무엇인가요?",
     * "answer": "비타민C가 풍부한 과일로는 오렌지, 키위, 딸기 등이 있습니다...",
     * "relatedFruits": [...]
     * }
     */
    @PostMapping("/ask")
    public ResponseEntity<?> askQuestion(
            @RequestBody FruitDTO.QuestionRequest request) {

        String question = request.getQuestion() == null ? "" : request.getQuestion().trim();
        if (question.isEmpty() || question.length() > MAX_QUESTION_LENGTH) {
            return ResponseEntity.badRequest().body(Map.of("message", "질문은 1~" + MAX_QUESTION_LENGTH + "자로 입력해 주세요."));
        }
        if (!takeQuota(SecurityContextHolder.getContext().getAuthentication().getName())) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(Map.of("message", "오늘 질문 횟수(" + DAILY_LIMIT + "회)를 다 썼어요. 내일 다시 이용해 주세요."));
        }
        request.setQuestion(question);
        log.info("과일 효능 질문 수신: {}자", question.length());

        FruitDTO.AnswerResponse response = fruitRAGService.answerQuestion(request);

        return ResponseEntity.ok(response);
    }

    /** 오늘 질문 한 번을 쓴다. 한도를 넘으면 false */
    boolean takeQuota(String username) {
        LocalDate today = LocalDate.now(KST);
        if (!today.equals(askCountDay)) {
            synchronized (askCounts) {
                if (!today.equals(askCountDay)) {
                    askCounts.clear();
                    askCountDay = today;
                }
            }
        }
        return askCounts.computeIfAbsent(username, k -> new AtomicInteger()).incrementAndGet() <= DAILY_LIMIT;
    }

    /**
     * 모든 과일 목록 조회
     */
    @GetMapping
    public ResponseEntity<List<FruitDTO.Response>> getAllFruits() {
        List<FruitDTO.Response> fruits = fruitRAGService.getAllFruits();
        return ResponseEntity.ok(fruits);
    }

    /**
     * 과일 정보 추가 (관리자용)
     * 
     * 예시 요청:
     * POST /api/fruits
     * {
     * "name": "사과",
     * "englishName": "Apple",
     * "benefits": "항산화 효과, 심혈관 건강 개선",
     * "nutrients": "비타민C, 식이섬유, 칼륨",
     * "description": "사과는 세계에서 가장 인기 있는 과일 중 하나입니다.",
     * "season": "가을",
     * "origin": "중앙아시아"
     * }
     */
    @PostMapping
    public ResponseEntity<FruitDTO.Response> addFruit(@RequestBody Fruit fruit) {
        log.info("새로운 과일 정보 추가: {}", fruit.getName());

        FruitDTO.Response response = fruitRAGService.saveFruit(fruit);

        return ResponseEntity.ok(response);
    }
}
