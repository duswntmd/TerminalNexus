package kr.pe.tn.config;

import org.junit.jupiter.api.Test;
import org.springframework.messaging.simp.stomp.StompCommand;

import static org.assertj.core.api.Assertions.assertThat;

/** 실시간 연결에서 화면이 쓰는 주소만 통하는지 */
class WebSocketRuleTest {

    @Test
    void 보내기는_app만() {
        assertThat(WebSocketConfig.allowed(StompCommand.SEND, "/app/omok/room/1/action")).isTrue();
        for (String d : new String[]{"/topic/public", "/topic/omok/room/1", "/user/누구/queue/whisper", "/queue/x", null}) {
            assertThat(WebSocketConfig.allowed(StompCommand.SEND, d)).as(d).isFalse();
        }
    }

    @Test
    void 듣기는_정해진_주소만_와일드카드_금지() {
        for (String d : new String[]{"/topic/public", "/topic/chess/room/ab-1", "/user/queue/whisper"}) {
            assertThat(WebSocketConfig.allowed(StompCommand.SUBSCRIBE, d)).as(d).isTrue();
        }
        for (String d : new String[]{"/queue/**", "/queue/whisper-userabc", "/topic/**", "/topic/*/room/*", "/user/누구/queue/whisper", "/**", null}) {
            assertThat(WebSocketConfig.allowed(StompCommand.SUBSCRIBE, d)).as(d).isFalse();
        }
        assertThat(WebSocketConfig.allowed(StompCommand.CONNECT, null)).isTrue();
        assertThat(WebSocketConfig.allowed(null, null)).isTrue(); // 하트비트
    }
}
