# 정보처리기사 필기 CBT 데일리 학습 플랫폼 (AGENTS.md)

이 프로젝트는 **정보처리기사 필기 핵심요약(001~376)**과 **실전 기출문제(2025-3, 2026-1, 2026-2 등)**를 연결하여 데일리 루틴으로 학습하고 실전 CBT 모의고사를 풀 수 있는 모바일 퍼스트 + PC 반응형 웹 애플리케이션입니다.

## 1. 5대 과목 표준 분류 코드 (`SubjectId`)

1. `subj-1-sw-design`: 1과목 소프트웨어 설계 (1~20번)
2. `subj-2-sw-dev`: 2과목 소프트웨어 개발 (21~40번)
3. `subj-3-db`: 3과목 데이터베이스 구축 (41~60번)
4. `subj-4-lang`: 4과목 프로그래밍 언어 활용 (61~80번)
5. `subj-5-is-mgmt`: 5과목 정보시스템 구축 관리 (81~100번)

## 2. 런타임 데이터 계약 (`public/data/`)

웹앱은 런타임에 `/data/concepts.json`과 `/data/exams.json`을 fetch하여 렌더링합니다.

- `public/data/concepts.json`: `CoreConcept[]`
  - `{ id, number, subjectId, title, examAppearances, importanceStars, summary, bullets, tables?, codeExamples?, imageUrls?, keywords?, supplement?: { explanation, memoryTip?, examTrap? }, pageNumber }`
- `public/data/exams.json`: `ExamDataset`
  - `{ rounds: ExamRound[], questions: ExamQuestion[] }`
  - `ExamQuestion`: `{ id, roundId, number, subjectId, questionText, codeSnippet?, tableData?, imageUrl?, choices: [string,string,string,string], answer: 1|2|3|4, clue, originalExplanation, choiceAnalyses: [string,string,string,string], linkedConceptIds }`

## 3. 핵심 기능 & UX 기준

- **4대 학습 모드**:
  1. **홈 데일리 코스**: 오늘의 핵심개념 5~10개 → 연계 기출 15문제 → 오답 복습 + 과목별 숙련도/합격선 지표.
  2. **핵심요약집(001~376)**: 과목 아코디언/필터, 중요도(★1~5) 필터, 실시간 검색, 키워드 가리기(암기 모드), `'보충'` 배지 섹션(`explanation`, `memoryTip`, `examTrap`), 연계 기출 리스트.
  3. **실전 CBT 모의고사**: 회차별(100문항 150분 타이머 모드 / 즉시 채점 학습 모드) 및 과목별 집중 풀이, 문항 번호 점프 격자, 과목별 40점 미만 과락 및 전체 평균 60점 이상 합격 판정 리포트.
  4. **오답노트 & 북마크**: 과목별 필터, 다시 풀기 모드.
- **환경 변수**:
  - `VITE_APP_PIN` (선택): 설정 시 앱 진입 전 간편 PIN 잠금 화면 표시 (미설정 시 즉시 진입).
  - `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (선택): `jeongcheogi_progress` 테이블 기반 `닉네임#PIN` 클라우드 동기화 (미설정 시 `localStorage` 자동 폴백).
- **데이터 무결성 검수**: `npm run verify` (`node scripts/verify-data.mjs`)
