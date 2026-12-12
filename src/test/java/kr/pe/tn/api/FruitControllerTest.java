package kr.pe.tn.api;

import kr.pe.tn.domain.fruit.dto.FruitDTO;
import kr.pe.tn.domain.fruit.service.FruitRAGService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** 과일 AI 질문: 길이 제한과 1인 하루 한도 (Gemini 무료 사용량 보호) */
class FruitControllerTest {

    private final FruitRAGService service = mock(FruitRAGService.class);
    private final FruitController controller = new FruitController(service);

    private static FruitDTO.QuestionRequest ask(String q) {
        FruitDTO.QuestionRequest r = new FruitDTO.QuestionRequest();
        r.setQuestion(q);
        return r;
    }

    private static void loginAs(String name) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(name, null, List.of()));
    }

    @AfterEach
    void clear() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void blankOrTooLongQuestionIsRejectedWithoutCallingAi() {
        loginAs("u1");
        assertThat(controller.askQuestion(ask("   ")).getStatusCode().value()).isEqualTo(400);
        assertThat(controller.askQuestion(ask(null)).getStatusCode().value()).isEqualTo(400);
        assertThat(controller.askQuestion(ask("가".repeat(FruitController.MAX_QUESTION_LENGTH + 1))).getStatusCode().value()).isEqualTo(400);
        verify(service, never()).answerQuestion(any());
    }

    @Test
    void dailyLimitReturns429() {
        when(service.answerQuestion(any())).thenReturn(FruitDTO.AnswerResponse.builder().answer("ok").build());
        loginAs("u2");
        for (int i = 0; i < FruitController.DAILY_LIMIT; i++) {
            assertThat(controller.askQuestion(ask("  사과 효능 ")).getStatusCode().value()).isEqualTo(200);
        }
        assertThat(controller.askQuestion(ask("사과 효능")).getStatusCode().value()).isEqualTo(429);
    }

    @Test
    void quotaIsPerUser() {
        for (int i = 0; i < FruitController.DAILY_LIMIT; i++) controller.takeQuota("a");
        assertThat(controller.takeQuota("a")).isFalse();
        assertThat(controller.takeQuota("b")).isTrue();
    }
}
