package kr.pe.tn.domain.user.service;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** 가입·수정 입력 규칙 */
class AccountRulesTest {

    @Test
    void username() {
        assertDoesNotThrow(() -> AccountRules.checkUsername("egosu_01"));
        assertDoesNotThrow(() -> AccountRules.checkUsername("user@example.com"));
        for (String bad : new String[] { null, "abc", "_abc", "한글아이디", "a b c d", "a".repeat(31), "abcd<script>" }) {
            assertThrows(IllegalArgumentException.class, () -> AccountRules.checkUsername(bad), String.valueOf(bad));
        }
    }

    @Test
    void password() {
        assertDoesNotThrow(() -> AccountRules.checkPassword("12345678"));
        assertThrows(IllegalArgumentException.class, () -> AccountRules.checkPassword("1234"));
        assertThrows(IllegalArgumentException.class, () -> AccountRules.checkPassword(null));
        assertThrows(IllegalArgumentException.class, () -> AccountRules.checkPassword("가".repeat(25)), "한글 25자 = 75바이트");
    }

    @Test
    void nickname() {
        assertEquals("에고 수", AccountRules.cleanNickname("  에고   수 "));
        assertEquals("탭 문자", AccountRules.cleanNickname("탭\t문자"));
        for (String bad : new String[] { null, "가", "가".repeat(21), "시스템", "익 명", "진짜관리자", "Admin", "<b>굵게</b>", "a\u200Bb" }) {
            assertThrows(IllegalArgumentException.class, () -> AccountRules.cleanNickname(bad), String.valueOf(bad));
        }
    }
}
