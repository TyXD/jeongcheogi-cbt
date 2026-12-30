import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  Play,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import type {
  CoreConcept,
  ExamDataset,
  ExamQuestion,
  SubjectId,
  UserStudyState,
} from '../types/study';
import { SUBJECTS, getSubjectMeta } from '../data/subjects';

interface WrongAnswerViewProps {
  concepts: CoreConcept[];
  exams: ExamDataset;
  studyState: UserStudyState;
  onLaunchResolve: (questions: ExamQuestion[], title: string) => void;
  onOpenConcept: (conceptId: string) => void;
}

export function WrongAnswerView({
  concepts,
  exams,
  studyState,
  onLaunchResolve,
  onOpenConcept,
}: WrongAnswerViewProps) {
  const [subTab, setSubTab] = useState<'wrong' | 'bookmarked-q' | 'bookmarked-c'>('wrong');
  const [subjectFilter, setSubjectFilter] = useState<SubjectId | 'all'>('all');

  const wrongQuestions = useMemo(() => {
    return exams.questions.filter((q) => {
      const att = studyState.questionAttempts[q.id];
      if (!att || att.isCorrect) return false;
      if (subjectFilter !== 'all' && q.subjectId !== subjectFilter) return false;
      return true;
    });
  }, [exams.questions, studyState.questionAttempts, subjectFilter]);

  const bookmarkedQuestions = useMemo(() => {
    return exams.questions.filter((q) => {
      const att = studyState.questionAttempts[q.id];
      if (!att?.bookmarked) return false;
      if (subjectFilter !== 'all' && q.subjectId !== subjectFilter) return false;
      return true;
    });
  }, [exams.questions, studyState.questionAttempts, subjectFilter]);

  const bookmarkedConcepts = useMemo(() => {
    const set = new Set(studyState.bookmarkedConcepts);
    return concepts.filter((c) => {
      if (!set.has(c.id)) return false;
      if (subjectFilter !== 'all' && c.subjectId !== subjectFilter) return false;
      return true;
    });
  }, [concepts, studyState.bookmarkedConcepts, subjectFilter]);

  const activeQuestionList = subTab === 'wrong' ? wrongQuestions : bookmarkedQuestions;

  return (
    <div className="wrong-view">
      <section className="card filter-panel">
        <div className="subtab-bar" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'wrong'}
            className={`subtab-btn ${subTab === 'wrong' ? 'subtab-btn--active' : ''}`}
            onClick={() => setSubTab('wrong')}
          >
            <XCircle size={15} aria-hidden="true" />
            <span>오답노트 ({wrongQuestions.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'bookmarked-q'}
            className={`subtab-btn ${subTab === 'bookmarked-q' ? 'subtab-btn--active' : ''}`}
            onClick={() => setSubTab('bookmarked-q')}
          >
            <Bookmark size={15} aria-hidden="true" />
            <span>북마크 기출 ({bookmarkedQuestions.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'bookmarked-c'}
            className={`subtab-btn ${subTab === 'bookmarked-c' ? 'subtab-btn--active' : ''}`}
            onClick={() => setSubTab('bookmarked-c')}
          >
            <BookOpen size={15} aria-hidden="true" />
            <span>북마크 개념 ({bookmarkedConcepts.length})</span>
          </button>
        </div>

        <div className="wrap-btn-grid">
          <button
            type="button"
            className={`filter-pill ${subjectFilter === 'all' ? 'filter-pill--active' : ''}`}
            onClick={() => setSubjectFilter('all')}
          >
            전체 과목
          </button>
          {SUBJECTS.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`filter-pill ${subjectFilter === s.id ? 'filter-pill--active' : ''}`}
              onClick={() => setSubjectFilter(s.id)}
            >
              {s.shortLabel} {s.title}
            </button>
          ))}
        </div>
      </section>

      {subTab !== 'bookmarked-c' ? (
        <>
          <div className="list-summary-bar">
            <span>
              {subTab === 'wrong' ? '미해결 오답' : '북마크한 기출'} {activeQuestionList.length}문항
            </span>
            <button
              type="button"
              className="btn btn--primary btn--sm"
              disabled={activeQuestionList.length === 0}
              onClick={() =>
                onLaunchResolve(
                  activeQuestionList,
                  subTab === 'wrong'
                    ? `오답노트 다시 풀기 (${activeQuestionList.length}문항)`
                    : `북마크 기출 풀이 (${activeQuestionList.length}문항)`
                )
              }
            >
              {subTab === 'wrong' ? (
                <RotateCcw size={15} aria-hidden="true" />
              ) : (
                <Play size={15} aria-hidden="true" />
              )}
              <span>전체 다시 풀기</span>
            </button>
          </div>

          {activeQuestionList.length === 0 ? (
            <section className="card empty-state">
              <p className="helper-text">
                {subTab === 'wrong'
                  ? '현재 필터 조건에 해당하는 미해결 오답이 없습니다.'
                  : '북마크한 기출문제가 아직 없습니다.'}
              </p>
            </section>
          ) : (
            <div className="wrong-list">
              {activeQuestionList.map((q) => {
                const subj = getSubjectMeta(q.subjectId);
                const att = studyState.questionAttempts[q.id];
                return (
                  <article key={q.id} className="card wrong-item-card">
                    <div className="wrong-item-card__top">
                      <div className="question-card__badges">
                        <span
                          className="subj-pill"
                          style={{ '--subj-color': subj.accentColor } as React.CSSProperties}
                        >
                          {subj.shortLabel}
                        </span>
                        <span className="meta-pill">
                          {q.roundId} · {q.number}번
                        </span>
                        {att && att.wrongCount > 0 && (
                          <span className="wrong-count-pill">오답 {att.wrongCount}회</span>
                        )}
                      </div>
                      <button
                        type="button"
                        className="btn btn--outline btn--sm"
                        onClick={() => onLaunchResolve([q], `${q.roundId} ${q.number}번 다시 풀기`)}
                      >
                        다시 풀기
                      </button>
                    </div>
                    <p className="wrong-item-card__stem">{q.questionText}</p>
                    {q.clue && <p className="wrong-item-card__clue">단서: {q.clue}</p>}
                  </article>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <>
          <div className="list-summary-bar">
            <span>북마크한 핵심개념 {bookmarkedConcepts.length}개</span>
          </div>
          {bookmarkedConcepts.length === 0 ? (
            <section className="card empty-state">
              <p className="helper-text">북마크한 핵심개념이 아직 없습니다.</p>
            </section>
          ) : (
            <div className="concept-cards-list">
              {bookmarkedConcepts.map((c) => {
                const subj = getSubjectMeta(c.subjectId);
                return (
                  <button
                    key={c.id}
                    type="button"
                    className="card concept-list-card"
                    onClick={() => onOpenConcept(c.id)}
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
                      </div>
                    </div>
                    <h3 className="concept-list-card__title">{c.title}</h3>
                    <p className="concept-list-card__summary">{c.summary}</p>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
