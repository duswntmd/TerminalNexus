package kr.pe.tn.domain.freeboard.service;

import kr.pe.tn.domain.freeboard.dto.FreeBoardCommentDTO;
import kr.pe.tn.domain.freeboard.dto.FreeBoardDTO;
import kr.pe.tn.domain.freeboard.entity.FreeBoard;
import kr.pe.tn.domain.freeboard.entity.FreeBoardComment;
import kr.pe.tn.domain.user.entity.UserEntity;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** 게시판 입력 검증과 지운 댓글 숨김 (스프링 없이 실행) */
class FreeBoardRulesTest {

    private static FreeBoardDTO.Request post(String title, String content) {
        FreeBoardDTO.Request r = new FreeBoardDTO.Request();
        r.setTitle(title);
        r.setContent(content);
        return r;
    }

    private static FreeBoardCommentDTO.Request comment(String text) {
        FreeBoardCommentDTO.Request r = new FreeBoardCommentDTO.Request();
        r.setComment(text);
        return r;
    }

    @Test
    void postValidation() {
        assertEquals("제목", FreeBoardService.validate(post("  제목  ", "본문")));
        assertThrows(IllegalArgumentException.class, () -> FreeBoardService.validate(post("   ", "본문")));
        assertThrows(IllegalArgumentException.class, () -> FreeBoardService.validate(post(null, "본문")));
        assertThrows(IllegalArgumentException.class, () -> FreeBoardService.validate(post("제목", " \n ")));
        assertThrows(IllegalArgumentException.class, () -> FreeBoardService.validate(post("가".repeat(201), "본문")));
        assertThrows(IllegalArgumentException.class, () -> FreeBoardService.validate(post("제목", "가".repeat(20001))));
        assertEquals("가".repeat(200), FreeBoardService.validate(post("가".repeat(200), "가".repeat(20000))));
    }

    @Test
    void commentValidation() {
        assertEquals("댓글", FreeBoardCommentService.validate(comment("  댓글 ")));
        assertThrows(IllegalArgumentException.class, () -> FreeBoardCommentService.validate(comment("  ")));
        assertThrows(IllegalArgumentException.class, () -> FreeBoardCommentService.validate(comment(null)));
        assertThrows(IllegalArgumentException.class, () -> FreeBoardCommentService.validate(comment("가".repeat(1001))));
    }

    @Test
    void deletedCommentHidesTextAndWriter() {
        UserEntity user = new UserEntity();
        FreeBoard board = FreeBoard.builder().title("t").content("c").user(user).build();
        FreeBoardComment c = FreeBoardComment.builder().comment("비밀 내용").freeBoard(board).user(user).isDeleted(true).build();
        FreeBoardCommentDTO.Response dto = FreeBoardCommentDTO.Response.from(c);
        assertEquals("", dto.getComment());
        assertEquals("", dto.getWriterNickname());
        assertEquals("", dto.getWriterUsername());
    }
}
