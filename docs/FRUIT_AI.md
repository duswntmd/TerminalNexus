# 과일 AI (RAG)

과일에 대해 물으면 DB에서 관련 과일 정보를 먼저 찾고, Gemini가 그 정보를 근거로 답하는 기능입니다. 화면 `/fruit-ai`, 로그인한 사용자만 쓸 수 있습니다.

- 모델: `gemini-2.5-flash-lite` (`FruitRAGService.java`)
- API 키: 서버 환경 변수 `GEMINI_API_KEY`. 없으면 이 기능만 동작하지 않습니다

## RAG란

언어 모델이 혼자 답하지 않고, 바깥 자료를 먼저 찾아 근거로 붙여 답하게 하는 방식입니다.

1. **찾기(Retrieval)**: 질문의 낱말로 DB에서 관련 과일을 찾음 (최대 5개)
2. **붙이기(Augmented)**: 찾은 과일 정보를 질문과 함께 모델에 전달
3. **답하기(Generation)**: 모델이 그 정보를 근거로 답하고, 화면에 참고한 과일 카드를 함께 보여 줌

```
질문 → Spring 서버 → ① DB에서 과일 검색 → ② Gemini 호출 (질문 + 찾은 정보) → ③ 답변 + 참고 과일 반환
```

## 데이터

- 서버가 처음 켜질 때 과일 8개(사과, 바나나, 오렌지, 딸기, 키위, 블루베리, 수박, 포도)를 넣습니다 (`FruitDataInitializer.java`)
- 검색은 이름, 효능, 영양소, 설명에 낱말이 들어 있는지로 찾습니다 (`FruitRepository.searchByKeyword`)

```sql
CREATE TABLE fruits (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL,
    english_name VARCHAR(100) NOT NULL,
    benefits TEXT,
    nutrients TEXT,
    description TEXT,
    season VARCHAR(100),
    origin VARCHAR(50)
);
```

## API

| 주소 | 권한 | 내용 |
|---|---|---|
| `POST /api/fruits/ask` | 로그인 | `{"question": "비타민C가 많은 과일은?"}` → 답변과 참고한 과일 목록 |
| `GET /api/fruits` | 로그인 | 과일 전체 목록 |
| `POST /api/fruits` | 관리자 | 과일 정보 추가. AI 답변의 재료가 되므로 관리자만 넣을 수 있음 |

## 파일

| 위치 | 역할 |
|---|---|
| `api/FruitController.java` | REST 주소 |
| `domain/fruit/service/FruitRAGService.java` | 검색 → 프롬프트 → Gemini 호출 |
| `domain/fruit/service/FruitDataInitializer.java` | 처음 데이터 |
| `domain/fruit/entity/Fruit.java`, `repository/FruitRepository.java` | 표와 검색 |
| `frontend/src/pages/FruitAIPage.jsx` | 화면 |

## 질문 예시

- 비타민C가 많은 과일은?
- 소화에 좋은 과일 추천해줘
- 운동 후 먹으면 좋은 과일은?

## 더 해 볼 만한 것

- 낱말 일치 대신 의미 검색(벡터 검색)
- 대화 기록을 이어서 묻기
- 영어 질문 지원
