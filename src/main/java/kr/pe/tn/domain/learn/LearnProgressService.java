package kr.pe.tn.domain.learn;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.util.Iterator;
import java.util.Optional;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
public class LearnProgressService {

    /** 절차서 33개·연습 20개를 다 해도 수십 KB 라 넉넉히 잡은 상한 */
    static final int MAX_BYTES = 200 * 1024;
    static final int MAX_KEYS = 600;
    /** 브라우저 저장 키 중 학습 기록만 받는다 */
    static final Pattern KEY = Pattern.compile("^tn\\.(playbook|playbook\\.plan|drill)\\.[a-z0-9-]{1,80}$|^tn\\.(bookmarks|read|pathdone|incident)$");

    private final LearnProgressRepository repository;
    private final ObjectMapper objectMapper;

    @Transactional(readOnly = true)
    public Optional<LearnProgressEntity> find(Long userId) {
        return repository.findByUserId(userId);
    }

    @Transactional
    public LearnProgressEntity save(Long userId, String data) {
        validate(data);
        LearnProgressEntity row = repository.findByUserId(userId).orElse(null);
        if (row == null) return repository.save(new LearnProgressEntity(userId, data));
        row.update(data);
        return row;
    }

    /** {키: 값} 객체이고, 키가 학습 기록 형식이며, 크기가 상한 안인지 */
    void validate(String data) {
        if (data == null || data.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES) {
            throw new IllegalArgumentException("학습 기록이 너무 큽니다.");
        }
        JsonNode root;
        try {
            root = objectMapper.readTree(data);
        } catch (Exception e) {
            throw new IllegalArgumentException("학습 기록 형식이 올바르지 않습니다.");
        }
        if (root == null || !root.isObject() || root.size() > MAX_KEYS) {
            throw new IllegalArgumentException("학습 기록 형식이 올바르지 않습니다.");
        }
        for (Iterator<String> it = root.fieldNames(); it.hasNext(); ) {
            if (!KEY.matcher(it.next()).matches()) throw new IllegalArgumentException("알 수 없는 학습 기록 항목이 있습니다.");
        }
    }
}
