# TerminalNexus 프론트엔드

React 19와 Vite로 만든 화면입니다. 프로젝트 전체 설명은 [루트 README](../README.md)를 보세요.

## 명령

```bash
npm install --legacy-peer-deps   # 의존성 설치
npm run dev                      # 개발 서버 http://localhost:5173 (API는 8080으로 프록시)
npm run build                    # 빌드 + 사전 렌더링 → dist/
npm run lint                     # ESLint
```

## 폴더

| 경로 | 내용 |
|---|---|
| `src/pages/` | 화면. 기능별 폴더 (`learn`, `tools`, `cert`, `lotto`, `freeboard`, `play` 등) |
| `src/components/` | 공통 컴포넌트 (헤더, 푸터, 관리자 바, 공지 띠, 방문 기록, 광고 자리, 공유 버튼) |
| `src/content/articles.js`, `opsArticles.js` | 서버 학습 글 원문 (기초, 운영기). 화면과 사전 렌더링이 함께 씀 |
| `src/content/searchIndex.js` | 사이트 검색 (`/search`). 메뉴·도구·학습 글·규칙 글을 모아 화면에서 찾음 |
| `src/content/rules.js` | 게임 규칙·입문 글 원문 (`/rules`). 숫자·그림은 `scripts/rules-test.mjs`로 엔진과 대조 |
| `src/pages/play/*/RULES.md` | 게임별 규칙 문서. 엔진 코드와 시험이 이 문서를 따름 |
| `src/locales/` | 한국어·영어 문구 |
| `src/nav.js` | 메뉴 정의. 헤더, 모바일 메뉴, 메인, 푸터가 함께 씀 |
| `src/util/sanitizeHtml.js` | 게시글 HTML 정화 (스크립트 제거, 유튜브 임베드만 허용) |
| `scripts/prerender.mjs` | 빌드 뒤 공개 페이지 HTML, `sitemap.xml`, `rss.xml` 생성 |
| `scripts/indexnow.mjs` | 배포 때 바뀐 페이지를 검색엔진에 알림 (Jenkins 전용) |
| `scripts/*-test.mjs` | 게임 엔진·AI·규칙 글 시험. 명령 목록은 [docs/DEVELOPMENT.md](../docs/DEVELOPMENT.md#시험) |

## 학습 글 추가

서버 기초 글은 `src/content/articles.js`, 직접 겪은 운영 기록은 `src/content/opsArticles.js`의 배열에 추가합니다. 화면, 목록, 검색, sitemap, RSS가 함께 갱신됩니다. 내용을 크게 고치면 `updated: 'YYYY-MM-DD'`를 넣어 화면·sitemap·구조화 데이터에 수정일이 나가게 합니다. 추가한 뒤 `node scripts/content-test.mjs`로 형식을 확인합니다 (운영기는 1,500자 이상, 내부 IP 금지).

```js
{
  slug: 'url-path',              // /learn/url-path
  title: '제목',
  desc: '검색 결과에 나올 한 줄 설명',
  date: '2026-11-01',
  tool: 'nginx',                 // (선택) 글 끝에 연결할 도구 id
  body: [
    { p: '문단' },
    { h: '소제목' },
    { code: 'sudo nginx -t' },
    { list: ['항목 1', '항목 2'] },
  ],
}
```

## 주의

- 검색엔진용 설명: 사전 렌더링은 설명(meta description)이 40자보다 짧으면 실패합니다. 메뉴 설명 한 줄뿐인 화면은 `scripts/pageDetails.mjs`에 설명과 본문을 보강합니다.
- 언어: 한국어(`locales/ko.json`)는 처음 파일에 들어 있고 영어는 영어를 고를 때 받습니다. 언어를 바꾸는 버튼은 `i18n.changeLanguage` 대신 `setLanguage`(`src/i18n.js`)를 씁니다.
- 화면(페이지)은 `App.jsx`에서 `lazyPage(() => import(...))`로 등록합니다. 첫 화면과 404만 처음 파일에 들어가고 나머지는 그 화면을 열 때 받습니다. 배포 직후 지워진 옛 파일을 요청하면 한 번 새로고침합니다 (`src/util/lazyPage.js`).
- `.env`의 `VITE_` 값은 빌드된 화면에 그대로 들어갑니다. 비밀값을 넣지 마세요.
- 공개 페이지를 추가하면 `scripts/prerender.mjs`에도 등록해야 검색엔진이 내용을 읽을 수 있습니다.
