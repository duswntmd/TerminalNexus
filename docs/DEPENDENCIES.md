# 의존성 관리 (pom.xml, frontend/package.json)

## 원칙

- **Spring Boot 부모 버전 하나로 맞춘다.** Spring, Tomcat, Hibernate, Jackson, MySQL 드라이버, Lombok 같은 라이브러리는 버전을 적지 않고 Boot가 정한 조합을 쓴다. 버전을 따로 적으면 조합이 어긋나 실행 중에 깨지기 쉽다.
- **올릴 때는 같은 줄의 최신 패치로.** 3.5.x 안에서 올리는 것은 보안 패치 위주라 안전하다. 4.x 같은 큰 버전은 코드 수정이 필요하니 따로 계획한다.
- **버전을 직접 적는 것은 Boot가 관리하지 않는 것만:** JJWT, QueryDSL(OpenFeign 포크), spring-dotenv. `<properties>`에 모아 둔다.
- **쓰지 않는 라이브러리는 넣지 않는다.** 안 쓰는 라이브러리도 취약점 경고와 jar 크기의 원인이 된다.

## 2026-12-23 정리 내용

| 항목 | 전 | 후 | 이유 |
|---|---|---|---|
| Spring Boot | 3.5.4 | 3.5.16 | Tomcat 10.1.43→10.1.55, Spring 6.2.9→6.2.19, Security 6.5.2→6.5.11 등 보안 패치 |
| QueryDSL | `com.querydsl` 5.1.0 | `io.github.openfeign.querydsl` 6.12 | 5.x의 orderBy 주입 취약점(CVE-2024-49203)은 원래 프로젝트에서 고쳐지지 않음. 포크는 6.10.1부터 수정. 패키지 이름은 `com.querydsl` 그대로라 코드 변경 없음 |
| JJWT | 0.12.6 | 0.12.7 | 패치 |
| Lombok | 1.18.30 고정 | Boot 관리 | 버전 맞춤 |
| 컴파일러 플러그인 | 3.8.1 고정, 설정 처리기 3.4.2 | Boot 관리, 부모 버전과 같게 | 버전 어긋남 정리 |
| 뺀 것 | Spring AI 1.0.0-M5(문서 리더 3종, Tika·PDFBox·POI 포함), MyBatis, Thymeleaf, Spring Web Services, Spring Data JDBC | - | 코드에서 쓰지 않음. 마일스톤(M5) 판은 보안 패치도 없음 |

결과: 런타임 라이브러리 216개 → 101개. 테스트 84개 통과, jar로 띄워 `/api/health`와 게시판 검색(QueryDSL) 확인.

## 버전 확인 방법

```bash
./mvnw -q dependency:tree -Dincludes=org.apache.tomcat.embed   # 특정 라이브러리 버전
./mvnw versions:display-parent-updates                          # 부모(Boot) 새 버전
./mvnw versions:display-property-updates                        # <properties>에 적은 버전
```

올린 뒤에는 `./mvnw clean test`와 `./mvnw clean package -DskipTests` 후 jar를 8091 포트로 띄워 확인한다.

## 프론트엔드 (npm)

- 설치는 Jenkins와 같이 `npm install --legacy-peer-deps`. 글쓰기 에디터(@toast-ui/react-editor 3.2.3)가 React 17까지만 적어 두어서 생기는 표기 충돌 때문이고, React 19에서 실제로는 잘 돈다.
- 점검은 `npm audit` (운영 코드만 보려면 `--omit=dev`). 고칠 때는 같은 큰 버전 안에서 올리고, 큰 버전을 넘어야 하면 짝이 되는 라이브러리(react-i18next 등)의 지원 범위를 먼저 확인한다.
- 에디터가 끌고 오는 dompurify는 `overrides`로 3.x 최신을 강제한다 (에디터는 2.x를 적어 둠).

### 2026-12-23 정리 (취약점 6건 → 0건)

| 라이브러리 | 전 | 후 | 내용 |
|---|---|---|---|
| dompurify | 3.4.17 | 3.5.2 | HTML 정화 우회(SAFE_FOR_TEMPLATES). 게시판 글 표시에 쓰임 |
| i18next / react-i18next | 25.7.2 / 16.4.1 | 26.7.2 / 16.6.6 | 번역 파일을 합칠 때 프로토타입 오염. 복수형·배열·영어 지연 로드 확인 |
| js-yaml | 4.1.0 | 4.3.3 | merge 키로 CPU 과다 사용·프로토타입 오염 (YAML 도구) |
| websocket-driver | 0.7.5 | 0.8.3 | sockjs-client가 끌고 오는 서버용 모듈. 브라우저에선 안 쓰지만 같이 올림 |

## 남은 것

- Spring Boot 4.x(Spring 7, Jakarta EE 11)로 가는 큰 업그레이드는 따로 진행한다. 3.5 줄의 지원이 끝나기 전에 한다.
- spring-dotenv 5.x는 큰 버전이라 4.0.0을 유지한다.
