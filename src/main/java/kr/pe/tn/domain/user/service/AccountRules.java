package kr.pe.tn.domain.user.service;

import java.text.Normalizer;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * 가입·정보 수정 입력 규칙 (서버에서 확인). 화면 검사만으로는 API 를 직접 부르는 요청을 막을 수 없다.
 * 기존 계정의 로그인에는 영향이 없고, 새로 가입하거나 닉네임·비밀번호를 바꿀 때만 적용한다.
 */
public final class AccountRules {

    private AccountRules() {}

    public static final int PASSWORD_MIN = 8;
    /** bcrypt 는 72바이트 뒤를 무시하므로 그보다 긴 비밀번호는 받지 않는다 */
    public static final int PASSWORD_MAX = 72;

    private static final Pattern USERNAME = Pattern.compile("^[A-Za-z0-9][A-Za-z0-9_.@-]{3,29}$");
    private static final Pattern NICK_BAD_CHARS = Pattern.compile("[\\p{Cntrl}<>\"'`\\\\/&]|\\p{Cf}");
    /** 채팅·게시판에서 시스템 메시지나 운영자로 보일 수 있는 이름 */
    private static final List<String> RESERVED = List.of("시스템", "익명", "관리자", "운영자", "운영진", "admin", "administrator", "system", "root", "anonymous", "tnhub", "terminalnexus");

    /** 소셜 회원 아이디(GOOGLE_…, NAVER_…)와 겹치면 그 사람이 소셜 로그인을 못 하게 된다 */
    private static final Pattern SOCIAL_PREFIX = Pattern.compile("^(google|naver)_.*", Pattern.CASE_INSENSITIVE);

    public static void checkUsername(String username) {
        if (username != null && SOCIAL_PREFIX.matcher(username).matches()) {
            throw new IllegalArgumentException("google_ 이나 naver_ 로 시작하는 아이디는 쓸 수 없어요.");
        }
        if (username == null || !USERNAME.matcher(username).matches()) {
            throw new IllegalArgumentException("아이디는 영문·숫자로 시작하는 4~30자(영문, 숫자, _ . @ -)로 정해 주세요.");
        }
    }

    public static void checkPassword(String password) {
        if (password == null || password.length() < PASSWORD_MIN) {
            throw new IllegalArgumentException("비밀번호는 " + PASSWORD_MIN + "자 이상으로 정해 주세요.");
        }
        if (password.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > PASSWORD_MAX) {
            throw new IllegalArgumentException("비밀번호가 너무 깁니다 (" + PASSWORD_MAX + "바이트까지).");
        }
    }

    /** 닉네임을 정리해서 돌려준다 (앞뒤 공백 제거, 연속 공백 하나로) */
    public static String cleanNickname(String nickname) {
        if (nickname == null) throw new IllegalArgumentException("닉네임을 입력해 주세요.");
        String n = Normalizer.normalize(nickname, Normalizer.Form.NFC).strip().replaceAll("\\s+", " ");
        if (n.codePointCount(0, n.length()) < 2 || n.codePointCount(0, n.length()) > 20) {
            throw new IllegalArgumentException("닉네임은 2~20자로 정해 주세요.");
        }
        if (NICK_BAD_CHARS.matcher(n).find()) {
            throw new IllegalArgumentException("닉네임에 쓸 수 없는 글자가 있어요 (< > \" ' ` \\ / & 와 보이지 않는 문자).");
        }
        String flat = n.replace(" ", "").toLowerCase(Locale.ROOT);
        for (String r : RESERVED) {
            if (flat.contains(r)) throw new IllegalArgumentException("'" + r + "' 이(가) 들어간 닉네임은 쓸 수 없어요.");
        }
        return n;
    }

    public static void checkEmail(String email) {
        if (email != null && email.length() > 100) throw new IllegalArgumentException("이메일이 너무 깁니다.");
    }
}
