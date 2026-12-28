# james387
JAMES의 인생 이야기 387 공식 홈페이지

> **JAMES 387** — *387 Stories, One Life* · 387개의 이야기, 하나의 인생
> 운영자: JAMES CHO · 스레드 [@seongoh.cho](https://www.threads.com/@seongoh.cho)
> 주소: https://iscorp0811-gmail.github.io/james387/

스레드에서 연재하는 인생 이야기를 번호(001~387)를 붙여 영구 보관하고,
누구나 쉽게 찾아 읽고 나눌 수 있게 만든 **무료 정적 홈페이지**입니다.
(GitHub Pages · 서버/DB/유료 API 없음 · 월 운영비 0원)

## 운영자께서 가장 먼저 읽으실 문서

👉 **[docs/운영자-사용설명서.md](docs/운영자-사용설명서.md)** — 새 글 등록, 수정, 공개 방법을 그림 없이도 따라 할 수 있게 정리했습니다.

## 한눈에 보는 구조

```
content/
  stories/        ← 실제 원고 (001.md, 002.md …) · _새글-양식.md 를 복사해서 쓰세요
  samples/        ← 테스트용 예시 글 (공개 전 삭제 또는 showSamples:false)
  pages/          ← 작가 소개(about) · 딸에게(daughter) · 전자책(books) 페이지 글
  csv/            ← 엑셀(CSV)로 여러 편을 한꺼번에 올리는 폴더 (묶음마다 파일 하나)
  stories-template.csv ← 엑셀로 관리하고 싶을 때 쓰는 양식
images/stories/   ← 이야기 대표 이미지
site.config.json  ← 사이트 설정 (제목, 스레드 주소, 예시 표시, 방문자 통계 등)
assets/           ← 디자인(CSS), 동작(JS), 글꼴, 아이콘
tools/            ← 홈페이지 생성기·검사 도구 (외부 라이브러리 없음)
.github/workflows/deploy.yml ← 원고를 올리면 자동으로 홈페이지 갱신
```

## 메뉴

| 메뉴 | 주소 |
| --- | --- |
| HOME 홈 | `/james387/` |
| STORIES 인생 이야기 387 | `/james387/stories/` · 개별 글 `/james387/stories/001/` |
| TOPICS 주제별 이야기 | `/james387/topics/` · `/james387/topics/family/` 등 8개 |
| 도명도사의 사자풀이 | `/james387/saja/` · 상황별 `/james387/saja/work/` 등 6칸 · 개별 편 `/james387/saja/001/` (원고: `content/saja/`) |
| 현장 이야기 | `/james387/field/` · 개별 편 `/james387/field/001/` (원고: `content/field/`) |
| FOR MY DAUGHTER 딸에게 | `/james387/for-my-daughter/` |
| ABOUT JAMES 작가 소개 | `/james387/about/` |
| BOOKS 전자책 | `/james387/books/` |
| THREADS 스레드 | https://www.threads.com/@seongoh.cho |
| SUBSCRIBE 새 글 소식 받기 | `/james387/subscribe/` · RSS `/james387/feed.xml` |
| 운영자 도구 (검색 비노출) | `/james387/admin/` · 새 글 쓰기 `/james387/admin/write/` · 일괄 등록 `/james387/admin/import/` |

## 개발자용 명령 (선택)

Node.js 18 이상만 있으면 됩니다. 설치할 패키지는 없습니다.

```bash
node tools/build.mjs          # _site/ 에 홈페이지 생성 (원고 검사 포함)
node tools/serve.mjs          # http://localhost:8387/james387/ 미리보기
node tools/check-links.mjs    # 깨진 내부 링크 검사
node tools/csv-to-md.mjs 파일.csv   # CSV → 원고 파일 변환
```

## 저작권 · 개인정보

- 글의 저작권은 작가(JAMES CHO)에게 있습니다.
- 디자인 그래픽(로고, 원고지, 책 표지, 대표 이미지)은 이 프로젝트에서 직접 제작했습니다.
- 글꼴: Pretendard(SIL OFL 1.1, 사이트에 포함), Noto Serif KR · Cormorant Garamond · (베트남어 페이지) Be Vietnam Pro · Noto Serif (SIL OFL 1.1, Google Fonts).
- 방문자 개인정보를 수집하지 않으며, 결제 기능이 없습니다. 읽기 설정(글자 크기)과 작성 중인 원고는 방문자 기기에만 저장됩니다.

## V4 — 다국어 기반 (2026-12-06)

- 한국어(기본) + 영어·일본어·인도네시아어·스페인어·타갈로그어 주소 구조: `/james387/en/` 등 — 지금은 모두 **준비 중**(검색 제외)
- 번역 원고: `content/translations/<언어>/`, 메뉴 문구: `i18n/<언어>.json`, 언어 공개 스위치: `site.config.json` → `languages`
- 운영자 화면: `/admin/translations/` (번역 상태·양식·비교), 내보내기: `node tools/export.mjs` 또는 Actions “원문·번역 내보내기”
- 원고 묶음 점검: `node tools/check-stories.mjs 130`
- 설명서: `docs/다국어-구조-설명서.md`, `docs/운영자-사용설명서.md` 11장, 검사 결과: `docs/V4-검사-보고서.md`

## V4.1 — 홈페이지 중심 운영 (2026-12-09)

- 베트남어 추가 → 총 7개 언어 기반: `/james387/vi/` (준비 중 · 검색 제외)
- 새 글 소식 받기 페이지 `/subscribe/` · RSS `feed.xml` · 푸터 “홈페이지 주소 복사”
- 홈 검색칸(번호·낱말), 목록에서 번호로 바로 가기, 문장 카드 만들기(독자 기기에서 PNG 생성)
- 전자책 페이지 “준비하고 있는 책” 안내, 선택 설정 `contactEmail` · `newsletterUrl` (비우면 숨김)
- 스레드 공유 주소를 Meta 공식 형식(`threads.com/intent/post`)으로 교체, 운영 양식의 계정 표기 @seongoh.cho 로 통일 (과거 게시물 주소는 보존)
- 이야기 페이지에 BreadcrumbList 구조화 데이터 추가
- 설명서: `docs/운영자-사용설명서.md` 12장, 검사 결과: `docs/V4.1-검사-보고서.md`
