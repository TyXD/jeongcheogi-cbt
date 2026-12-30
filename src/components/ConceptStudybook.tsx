import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Eye,
  EyeOff,
  FileQuestion,
  Lightbulb,
  Search,
  Sparkles,
  Star,
  ZoomIn,
} from 'lucide-react';
import type { CoreConcept, ExamQuestion, SubjectId } from '../types/study';
import { SUBJECTS, getSubjectMeta } from '../data/subjects';
import { resolveAssetUrl } from '../lib/dataLoader';
import { CodeBlock } from './CodeBlock';
import { ResponsiveTable } from './ResponsiveTable';
import { LightDismissDialog } from './LightDismissDialog';

interface ConceptStudybookProps {
  concepts: CoreConcept[];
  questions: ExamQuestion[];
  selectedConceptId: string | null;
  completedConcepts: Set<string>;
  bookmarkedConcepts: Set<string>;
  initialSubjectFilter?: SubjectId | 'all';
  onSelectConcept: (id: string | null) => void;
  onToggleComplete: (id: string) => void;
  onToggleBookmark: (id: string) => void;
  onOpenQuestion: (questionId: string) => void;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function renderMaskedText(
  text: string,
  keywords: string[],
  maskEnabled: boolean,
  revealedKeys: Set<string>,
  onReveal: (kw: string) => void
): React.ReactNode {
  if (!maskEnabled || !keywords.length) return text;
  const cleanKeywords = Array.from(
    new Set(keywords.map((k) => k.trim()).filter((k) => k.length >= 2))
  ).sort((a, b) => b.length - a.length);

  if (!cleanKeywords.length) return text;

  const pattern = new RegExp(`(${cleanKeywords.map(escapeRegExp).join('|')})`, 'gi');
  const parts = text.split(pattern);

  return parts.map((part, idx) => {
    const matched = cleanKeywords.find((kw) => kw.toLowerCase() === part.toLowerCase());
    if (!matched) return <React.Fragment key={idx}>{part}</React.Fragment>;

    const keyLower = matched.toLowerCase();
    const isRevealed = revealedKeys.has(keyLower);
    return (
      <button
        key={idx}
        type="button"
        className={`mask-blank ${isRevealed ? 'mask-blank--revealed' : ''}`}
        onClick={() => onReveal(keyLower)}
        title={isRevealed ? '키워드 확인됨' : '터치하여 키워드 확인'}
      >
        {isRevealed ? part : '???'}
      </button>
    );
  });
}

export function ConceptStudybook({
  concepts,
  questions,
  selectedConceptId,
  completedConcepts,
  bookmarkedConcepts,
  initialSubjectFilter = 'all',
  onSelectConcept,
  onToggleComplete,
  onToggleBookmark,
  onOpenQuestion,
}: ConceptStudybookProps) {
  const [subjectFilter, setSubjectFilter] = useState<SubjectId | 'all'>(initialSubjectFilter);
  const [starFilter, setStarFilter] = useState<number>(0);
  const [statusFilter, setStatusFilter] = useState<'all' | 'todo' | 'done' | 'bookmarked'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [maskMode, setMaskMode] = useState(false);
  const [revealedKeywords, setRevealedKeywords] = useState<Set<string>>(new Set());
  const [zoomImage, setZoomImage] = useState<string | null>(null);

  const filteredConcepts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return concepts.filter((c) => {
      if (subjectFilter !== 'all' && c.subjectId !== subjectFilter) return false;
      if (starFilter === 5 && c.importanceStars < 5) return false;
      if (starFilter === 4 && c.importanceStars < 4) return false;
      if (starFilter === 3 && c.importanceStars < 3) return false;
      if (starFilter === 2 && c.importanceStars > 2) return false;
      if (statusFilter === 'todo' && completedConcepts.has(c.id)) return false;
      if (statusFilter === 'done' && !completedConcepts.has(c.id)) return false;
      if (statusFilter === 'bookmarked' && !bookmarkedConcepts.has(c.id)) return false;

      if (q) {
        const numStr = String(c.number).padStart(3, '0');
        const haystack = [
          numStr,
          String(c.number),
          c.title,
          c.summary,
          ...(c.bullets || []),
          ...(c.keywords || []),
          c.supplement?.explanation || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [concepts, subjectFilter, starFilter, statusFilter, searchQuery, completedConcepts, bookmarkedConcepts]);

  const activeConcept = useMemo(
    () => concepts.find((c) => c.id === selectedConceptId) || null,
    [concepts, selectedConceptId]
  );

  const activeIndexInFiltered = useMemo(() => {
    if (!activeConcept) return -1;
    return filteredConcepts.findIndex((c) => c.id === activeConcept.id);
  }, [activeConcept, filteredConcepts]);

  const linkedQuestions = useMemo(() => {
    if (!activeConcept) return [];
    return questions.filter((q) => q.linkedConceptIds?.includes(activeConcept.id));
  }, [activeConcept, questions]);

  const handleToggleReveal = (kwLower: string) => {
    setRevealedKeywords((prev) => {
      const next = new Set(prev);
      if (next.has(kwLower)) next.delete(kwLower);
      else next.add(kwLower);
      return next;
    });
  };

  const handleSelectConceptWithReset = (id: string | null) => {
    setRevealedKeywords(new Set());
    onSelectConcept(id);
  };

  if (concepts.length === 0) {
    return (
      <section className="card empty-state">
        <h2>핵심요약집 데이터를 준비 중입니다</h2>
        <p className="helper-text">
          <code>public/data/concepts.json</code> 파일이 생성되면 핵심 001~376 요약 노트가 자동으로
          표시됩니다.
        </p>
      </section>
    );
  }

  // Detail Reader View
  if (activeConcept) {
    const subj = getSubjectMeta(activeConcept.subjectId);
    const isCompleted = completedConcepts.has(activeConcept.id);
    const isBookmarked = bookmarkedConcepts.has(activeConcept.id);
    const prevConcept =
      activeIndexInFiltered > 0 ? filteredConcepts[activeIndexInFiltered - 1] : null;
    const nextConcept =
      activeIndexInFiltered >= 0 && activeIndexInFiltered < filteredConcepts.length - 1
        ? filteredConcepts[activeIndexInFiltered + 1]
        : null;
    const keywords = activeConcept.keywords || [];

    return (
      <div className="studybook-reader">
        <div className="reader-toolbar card">
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => handleSelectConceptWithReset(null)}
          >
            <ChevronLeft size={16} aria-hidden="true" />
            <span>목록</span>
          </button>

          <div className="reader-toolbar__right">
            <button
              type="button"
              className={`btn btn--sm ${maskMode ? 'btn--primary' : 'btn--outline'}`}
              onClick={() => {
                setMaskMode((v) => !v);
                setRevealedKeywords(new Set());
              }}
              aria-pressed={maskMode}
            >
              {maskMode ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
              <span>{maskMode ? '키워드 가리는 중' : '키워드 암기모드'}</span>
            </button>

            <button
              type="button"
              className="btn btn--ghost btn--sm"
              disabled={!prevConcept}
              onClick={() => prevConcept && handleSelectConceptWithReset(prevConcept.id)}
              aria-label="이전 핵심개념"
            >
              <ChevronLeft size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              disabled={!nextConcept}
              onClick={() => nextConcept && handleSelectConceptWithReset(nextConcept.id)}
              aria-label="다음 핵심개념"
            >
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
        </div>

        <article className="card concept-detail">
          <header className="concept-detail__header">
            <div className="concept-detail__meta-row">
              <span className="concept-num-badge">
                핵심 {String(activeConcept.number).padStart(3, '0')}
              </span>
              <span
                className="subj-pill"
                style={{ '--subj-color': subj.accentColor } as React.CSSProperties}
              >
                {subj.shortLabel} · {subj.title}
              </span>
              <span className="stars-pill" aria-label={`중요도 별 ${activeConcept.importanceStars}개`}>
                {'★'.repeat(activeConcept.importanceStars)}
                {'☆'.repeat(5 - activeConcept.importanceStars)}
              </span>
              <span className="page-pill">p.{activeConcept.pageNumber}</span>
            </div>

            <div className="concept-detail__title-row">
              <h2 className="concept-detail__title">{activeConcept.title}</h2>
              <button
                type="button"
                className={`icon-btn ${isBookmarked ? 'icon-btn--bookmarked' : ''}`}
                onClick={() => onToggleBookmark(activeConcept.id)}
                aria-label={isBookmarked ? '북마크 해제' : '북마크 추가'}
              >
                {isBookmarked ? (
                  <BookmarkCheck size={20} aria-hidden="true" />
                ) : (
                  <Bookmark size={20} aria-hidden="true" />
                )}
              </button>
            </div>

            {activeConcept.examAppearances?.length > 0 && (
              <div className="appearances-row">
                <span className="appearances-label">기출 출제:</span>
                {activeConcept.examAppearances.map((app, i) => (
                  <span key={i} className="appearance-chip">
                    {app}
                  </span>
                ))}
              </div>
            )}
          </header>

          {maskMode && keywords.length > 0 && (
            <div className="mask-banner">
              <span>핵심 키워드가 가려져 있습니다. 빈칸을 터치해 정답을 확인하세요.</span>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => {
                  if (revealedKeywords.size >= keywords.length) {
                    setRevealedKeywords(new Set());
                  } else {
                    setRevealedKeywords(new Set(keywords.map((k) => k.trim().toLowerCase())));
                  }
                }}
              >
                {revealedKeywords.size >= keywords.length ? '모두 다시 가리기' : '모두 보기'}
              </button>
            </div>
          )}

          <section className="concept-section">
            <h3 className="concept-section__title">핵심 요약</h3>
            <p className="concept-summary-text">
              {renderMaskedText(
                activeConcept.summary,
                keywords,
                maskMode,
                revealedKeywords,
                handleToggleReveal
              )}
            </p>
          </section>

          {activeConcept.bullets?.length > 0 && (
            <section className="concept-section">
              <h3 className="concept-section__title">핵심 포인트</h3>
              <ul className="concept-bullets">
                {activeConcept.bullets.map((b, idx) => (
                  <li key={idx}>
                    {renderMaskedText(b, keywords, maskMode, revealedKeywords, handleToggleReveal)}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {activeConcept.codeExamples?.map((ex, idx) => (
            <section key={idx} className="concept-section">
              <CodeBlock language={ex.language} title={ex.title} code={ex.code} />
            </section>
          ))}

          {activeConcept.tables?.map((tbl, idx) => (
            <section key={idx} className="concept-section">
              <ResponsiveTable table={tbl} defaultCaption={`핵심 정리 표 ${idx + 1}`} />
            </section>
          ))}

          {activeConcept.imageUrls && activeConcept.imageUrls.length > 0 && (
            <section className="concept-section">
              <h3 className="concept-section__title">도해 · 참고 그림</h3>
              <div className="concept-images-grid">
                {activeConcept.imageUrls.map((rawUrl, idx) => {
                  const src = resolveAssetUrl(rawUrl);
                  return (
                    <button
                      key={idx}
                      type="button"
                      className="question-image-btn"
                      onClick={() => setZoomImage(src)}
                    >
                      <img src={src} alt={`${activeConcept.title} 참고 이미지 ${idx + 1}`} loading="lazy" />
                      <span className="question-image-zoom-badge">
                        <ZoomIn size={14} aria-hidden="true" />
                        <span>확대</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {activeConcept.supplement && (
            <section className="supplement-box" aria-label="보충 설명">
              <div className="supplement-box__head">
                <span className="supplement-badge">
                  <Sparkles size={13} aria-hidden="true" />
                  <span>보충</span>
                </span>
                <span className="supplement-box__sub">이해 보강 & 암기 · 출제 함정</span>
              </div>

              <p className="supplement-box__explanation">{activeConcept.supplement.explanation}</p>

              {activeConcept.supplement.memoryTip && (
                <div className="supplement-tip">
                  <div className="supplement-tip__label">
                    <Lightbulb size={15} aria-hidden="true" />
                    <span>암기 팁</span>
                  </div>
                  <p>{activeConcept.supplement.memoryTip}</p>
                </div>
              )}

              {activeConcept.supplement.examTrap && (
                <div className="supplement-trap">
                  <div className="supplement-trap__label">
                    <AlertTriangle size={15} aria-hidden="true" />
                    <span>출제 함정</span>
                  </div>
                  <p>{activeConcept.supplement.examTrap}</p>
                </div>
              )}
            </section>
          )}

          {keywords.length > 0 && (
            <section className="concept-section">
              <h3 className="concept-section__title">핵심 키워드</h3>
              <div className="keyword-tags">
                {keywords.map((kw, idx) => {
                  const keyLower = kw.trim().toLowerCase();
                  const hidden = maskMode && !revealedKeywords.has(keyLower);
                  return (
                    <button
                      key={idx}
                      type="button"
                      className={`keyword-tag ${hidden ? 'keyword-tag--hidden' : ''}`}
                      onClick={() => maskMode && handleToggleReveal(keyLower)}
                    >
                      {hidden ? '???' : `#${kw}`}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          <div className="concept-complete-bar">
            <button
              type="button"
              className={`btn btn--full ${isCompleted ? 'btn--ok' : 'btn--primary'}`}
              onClick={() => onToggleComplete(activeConcept.id)}
            >
              {isCompleted ? (
                <>
                  <CheckCircle2 size={18} aria-hidden="true" />
                  <span>학습 완료됨 (터치하여 해제)</span>
                </>
              ) : (
                <>
                  <Circle size={18} aria-hidden="true" />
                  <span>이 핵심개념 학습 완료 체크</span>
                </>
              )}
            </button>
          </div>
        </article>

        <section className="card linked-q-section">
          <div className="section-head">
            <h3 className="section-head__title">
              <FileQuestion size={17} aria-hidden="true" />
              <span>연계 기출문제 ({linkedQuestions.length}문항)</span>
            </h3>
          </div>
          {linkedQuestions.length === 0 ? (
            <p className="helper-text">이 핵심개념에 직접 연결된 기출문제가 아직 없습니다.</p>
          ) : (
            <div className="linked-q-list">
              {linkedQuestions.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  className="linked-q-item"
                  onClick={() => onOpenQuestion(q.id)}
                >
                  <span className="linked-q-item__meta">
                    {q.roundId} · {q.number}번
                  </span>
                  <span className="linked-q-item__text">{q.questionText}</span>
                </button>
              ))}
            </div>
          )}
        </section>

        <LightDismissDialog
          open={Boolean(zoomImage)}
          onClose={() => setZoomImage(null)}
          title="핵심개념 이미지 확대"
          wide
        >
          <div className="zoom-img-wrap">
            {zoomImage && <img src={zoomImage} alt="확대 이미지" />}
          </div>
        </LightDismissDialog>
      </div>
    );
  }

  // List & Filter View
  return (
    <div className="studybook-list-view">
      <section className="card filter-panel">
        <div className="search-input-wrap">
          <Search size={17} className="search-input-icon" aria-hidden="true" />
          <input
            type="search"
            className="field-input search-input"
            placeholder="핵심 번호(예: 042), 제목, 키워드 검색..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="filter-group">
          <span className="filter-group__label">과목</span>
          <div className="wrap-btn-grid">
            <button
              type="button"
              className={`filter-pill ${subjectFilter === 'all' ? 'filter-pill--active' : ''}`}
              onClick={() => setSubjectFilter('all')}
            >
              전체 ({concepts.length})
            </button>
            {SUBJECTS.map((s) => {
              const count = concepts.filter((c) => c.subjectId === s.id).length;
              return (
                <button
                  key={s.id}
                  type="button"
                  className={`filter-pill ${subjectFilter === s.id ? 'filter-pill--active' : ''}`}
                  onClick={() => setSubjectFilter(s.id)}
                >
                  {s.shortLabel} {s.title} ({count})
                </button>
              );
            })}
          </div>
        </div>

        <div className="filter-row-dual">
          <div className="filter-group">
            <span className="filter-group__label">중요도</span>
            <div className="wrap-btn-grid">
              {[
                { val: 0, label: '전체' },
                { val: 5, label: '★5 최빈출' },
                { val: 4, label: '★4 이상' },
                { val: 3, label: '★3 이상' },
                { val: 2, label: '★1~2' },
              ].map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  className={`filter-pill ${starFilter === opt.val ? 'filter-pill--active' : ''}`}
                  onClick={() => setStarFilter(opt.val)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="filter-group">
            <span className="filter-group__label">상태</span>
            <div className="wrap-btn-grid">
              {[
                { val: 'all' as const, label: '전체' },
                { val: 'todo' as const, label: '미학습' },
                { val: 'done' as const, label: '완료' },
                { val: 'bookmarked' as const, label: '북마크' },
              ].map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  className={`filter-pill ${statusFilter === opt.val ? 'filter-pill--active' : ''}`}
                  onClick={() => setStatusFilter(opt.val)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <div className="list-summary-bar">
        <span>검색 결과 {filteredConcepts.length}개</span>
        <button
          type="button"
          className={`btn btn--sm ${maskMode ? 'btn--primary' : 'btn--outline'}`}
          onClick={() => setMaskMode((v) => !v)}
        >
          {maskMode ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
          <span>{maskMode ? '암기모드 ON' : '암기모드 OFF'}</span>
        </button>
      </div>

      {filteredConcepts.length === 0 ? (
        <section className="card empty-state">
          <p className="helper-text">조건에 맞는 핵심개념이 없습니다. 필터를 조정해 보세요.</p>
        </section>
      ) : (
        <div className="concept-cards-list">
          {filteredConcepts.map((c) => {
            const subj = getSubjectMeta(c.subjectId);
            const done = completedConcepts.has(c.id);
            const bookmarked = bookmarkedConcepts.has(c.id);
            return (
              <button
                key={c.id}
                type="button"
                className={`card concept-list-card ${done ? 'concept-list-card--done' : ''}`}
                onClick={() => handleSelectConceptWithReset(c.id)}
              >
                <div className="concept-list-card__top">
                  <div className="concept-list-card__left">
                    <span className="concept-num-badge">
                      핵심 {String(c.number).padStart(3, '0')}
                    </span>
                    <span
                      className="subj-dot-label"
                      style={{ '--subj-color': subj.accentColor } as React.CSSProperties}
                    >
                      {subj.shortLabel}
                    </span>
                    <span className="stars-inline" aria-label={`별 ${c.importanceStars}개`}>
                      <Star size={12} fill="currentColor" aria-hidden="true" />
                      {c.importanceStars}
                    </span>
                    {c.supplement && <span className="mini-supplement-tag">보충</span>}
                  </div>
                  <div className="concept-list-card__right">
                    {bookmarked && (
                      <BookmarkCheck size={16} className="icon-gold" aria-label="북마크됨" />
                    )}
                    {done && (
                      <CheckCircle2 size={16} className="icon-ok" aria-label="학습 완료" />
                    )}
                  </div>
                </div>
                <h3 className="concept-list-card__title">{c.title}</h3>
                <p className="concept-list-card__summary">{c.summary}</p>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
