package kr.pe.tn.api;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

/** 채팅 내용 정리: 빈 메시지는 버리고 긴 메시지는 자른다 */
class ChatContentTest {

    @Test
    void cleansContent() {
        assertNull(ChatController.cleanContent(null));
        assertNull(ChatController.cleanContent("   \n "));
        assertEquals("안녕", ChatController.cleanContent("  안녕 "));
        assertEquals(ChatController.MAX_CONTENT, ChatController.cleanContent("가".repeat(5000)).length());
    }
}
