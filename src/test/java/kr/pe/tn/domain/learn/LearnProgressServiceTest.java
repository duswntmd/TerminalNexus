package kr.pe.tn.domain.learn;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;

class LearnProgressServiceTest {

    private final LearnProgressService service = new LearnProgressService(mock(LearnProgressRepository.class), new ObjectMapper());

    @Test
    void 학습_기록_키만_받는다() {
        assertThatCode(() -> service.validate("{\"tn.playbook.ssh-port-change\":\"[0,1]\",\"tn.playbook.plan.xfs-repair\":\"{}\",\"tn.drill.fstab-check\":\"{}\",\"tn.bookmarks\":\"[]\",\"tn.read\":\"[]\",\"tn.pathdone\":\"{}\",\"tn.incident\":\"{}\"}"))
                .doesNotThrowAnyException();
        assertThatCode(() -> service.validate("{}")).doesNotThrowAnyException();
    }

    @Test
    void 다른_키나_형식은_거절() {
        assertThatThrownBy(() -> service.validate("{\"accessToken\":\"x\"}")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> service.validate("{\"tn.playbook.../x\":\"1\"}")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> service.validate("[1,2]")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> service.validate("not json")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> service.validate(null)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void 너무_크면_거절() {
        String big = "{\"tn.bookmarks\":\"" + "a".repeat(LearnProgressService.MAX_BYTES) + "\"}";
        assertThatThrownBy(() -> service.validate(big)).isInstanceOf(IllegalArgumentException.class);
    }
}
