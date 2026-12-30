import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Flame,
  ListChecks,
  RotateCcw,
  Target,
} from 'lucide-react';
import type {
  CoreConcept,
  ExamDataset,
  ExamQuestion,
  SubjectId,
  UserStudyState,
} from '../types/study';
import { SUBJECTS } from '../data/subjects';
import { getTodayKey } from '../lib/sync';

interface HomeDailyCourseProps {
  concepts: CoreConcept[];
  exams: ExamDataset;
  studyState: UserStudyState;
  onStartDailyConcepts: (conceptId: string) => void;
  onStartDailyQuiz: (questions: ExamQuestion[], title: string) => void;
  onStartWrongReview: (questions: ExamQuestion[]) => void;
  onOpenSubjectConcepts: (subjectId: SubjectId) => void;
  onOpenCbtTab: () => void;
}

export function HomeDailyCourse({
  concepts,
  exams,
  studyState,
  onStartDailyConcepts,
  onStartDailyQuiz,
  onStartWrongReview,
  onOpenSubjectConcepts,
  onOpenCbtTab,
}: HomeDailyCourseProps) {
  const [dailyConceptTarget, setDailyConceptTarget] = useState<number>(7);
  const completedSet = useMemo(
    () => new Set(studyState.completedConcepts),
    [studyState.completedConcepts]
  );

  const todayKey = getTodayKey();
  const todayLog = studyState.dailyLogs[todayKey] || {
    conceptsRead: [],
    questionsSolved: [],
    completedCourse: false,
  };

  // Step 1: Today's 5~10 uncompleted core concepts (prioritize higher importance, then sequential)
  const dailyConcepts = useMemo(() => {
    const uncompleted = concepts.filter((c) => !completedSet.has(c.id));
    const pool = uncompleted.length > 0 ? uncompleted : concepts;
    return pool.slice(0, dailyConceptTarget);
  }, [concepts, completedSet, dailyConceptTarget]);

  // Step 2: 15 Linked Exam Questions (prefer linked to today's concepts / recently completed, then unsolved)
  const dailyQuestions = useMemo(() => {
    if (!exams.questions.length) return [];
    const targetConceptIds = new Set([
      ...dailyConcepts.map((c) => c.id),
      ...todayLog.conceptsRead,
    ]);
    const linked = exams.questions.filter((q) =>
      q.linkedConceptIds?.some((cid) => targetConceptIds.has(cid))
    );
    const unsolvedLinked = linked.filter((q) => !studyState.questionAttempts[q.id]);
    const otherUnsolved = exams.questions.filter(
      (q) => !studyState.questionAttempts[q.id] && !unsolvedLinked.includes(q)
    );
    const fallback = exams.questions.filter(
      (q) => !unsolvedLinked.includes(q) && !otherUnsolved.includes(q)
    );
    return [...unsolvedLinked, ...linked.filter((q) => !unsolvedLinked.includes(q)), ...otherUnsolved, ...fallback].slice(
      0,
      15
    );
  }, [exams.questions, dailyConcepts, todayLog.conceptsRead, studyState.questionAttempts]);

  // Step 3: Wrong-Answer Review
  const wrongQuestions = useMemo(() => {
    return exams.questions.filter((q) => {
      const att = studyState.questionAttempts[q.id];
      return att && !att.isCorrect;
    });
  }, [exams.questions, studyState.questionAttempts]);

  // Overall stats
  const totalSolved = Object.keys(studyState.questionAttempts).length;
  const totalCorrect = Object.values(studyState.questionAttempts).filter((a) => a.isCorrect).length;
  const overallAccuracy = totalSolved > 0 ? Math.round((totalCorrect / totalSolved) * 100) : 0;

  // Subject mastery stats
  const subjectStats = useMemo(() => {
    return SUBJECTS.map((subj) => {
      const subjConcepts = concepts.filter((c) => c.subjectId === subj.id);
      const doneConcepts = subjConcepts.filter((c) => completedSet.has(c.id)).length;
      const conceptPct =
        subjConcepts.length > 0 ? Math.round((doneConcepts / subjConcepts.length) * 100) : 0;

      const subjQs = exams.questions.filter((q) => q.subjectId === subj.id);
      const solvedQs = subjQs.filter((q) => Boolean(studyState.questionAttempts[q.id]));
      const correctQs = solvedQs.filter((q) => studyState.questionAttempts[q.id]?.isCorrect);
      const qAccuracy =
        solvedQs.length > 0 ? Math.round((correctQs.length / solvedQs.length) * 100) : null;

      return {
        subj,
        totalConcepts: subjConcepts.length,
        doneConcepts,
        conceptPct,
        totalQs: subjQs.length,
        solvedQs: solvedQs.length,
        qAccuracy,
      };
    });
  }, [concepts, completedSet, exams.questions, studyState.questionAttempts]);

  const step1DoneCount = todayLog.conceptsRead.length;
  const step2DoneCount = todayLog.questionsSolved.length;

  return (
    <div className="home-view">
      {/* Hero Summary Card */}
      <section className="card hero-card">
        <div className="hero-card__top">
          <div>
            <span className="hero-badge">
              <Flame size={14} aria-hidden="true" />
              <span>오늘의 데일리 코스</span>
            </span>
            <h1 className="hero-card__title">정보처리기사 필기 원패스 루틴</h1>
          </div>
          <div className="target-select" aria-label="오늘 목표 개념 수">
            {[5, 7, 10].map((n) => (
              <button
                key={n}
                type="button"
                className={`target-chip ${dailyConceptTarget === n ? 'target-chip--active' : ''}`}
                onClick={() => setDailyConceptTarget(n)}
              >
                {n}개
              </button>
            ))}
          </div>
        </div>

        <div className="kpi-grid">
          <div className="kpi-box">
            <span className="kpi-box__label">핵심개념 진도</span>
            <strong className="kpi-box__val">
              {studyState.completedConcepts.length}
              <small>/{concepts.length || 376}</small>
            </strong>
          </div>
          <div className="kpi-box">
            <span className="kpi-box__label">기출 풀이</span>
            <strong className="kpi-box__val">
              {totalSolved}
              <small>/{exams.questions.length || 300}</small>
            </strong>
          </div>
          <div className="kpi-box">
            <span className="kpi-box__label">누적 정답률</span>
            <strong className="kpi-box__val">
              {overallAccuracy}
              <small>%</small>
            </strong>
          </div>
          <div className="kpi-box">
            <span className="kpi-box__label">미해결 오답</span>
            <strong className="kpi-box__val kpi-box__val--err">
              {wrongQuestions.length}
              <small>문항</small>
            </strong>
          </div>
        </div>
      </section>

      {/* 3-Step Daily Routine */}
      <section className="card routine-card">
        <div className="section-head">
          <h2 className="section-head__title">
            <Target size={18} aria-hidden="true" />
            <span>오늘의 3단계 학습 루틴</span>
          </h2>
          <span className="helper-text">{todayKey}</span>
        </div>

        <div className="routine-steps">
          {/* Step 1 */}
          <div className="routine-step">
            <div className="routine-step__num">1</div>
            <div className="routine-step__body">
              <div className="routine-step__head">
                <h3>핵심개념 {dailyConceptTarget}개 익히기</h3>
                <span className="routine-step__status">
                  오늘 {step1DoneCount}/{dailyConceptTarget}
                </span>
              </div>
              <p className="routine-step__desc">
                {dailyConcepts.length > 0
                  ? `핵심 ${String(dailyConcepts[0].number).padStart(3, '0')} "${dailyConcepts[0].title}" 외 ${Math.max(0, dailyConcepts.length - 1)}개`
                  : '핵심요약집 데이터를 불러오는 중입니다.'}
              </p>
              <button
                type="button"
                className="btn btn--primary btn--sm"
                disabled={dailyConcepts.length === 0}
                onClick={() => dailyConcepts[0] && onStartDailyConcepts(dailyConcepts[0].id)}
              >
                <BookOpen size={15} aria-hidden="true" />
                <span>핵심학습 시작</span>
                <ArrowRight size={14} aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Step 2 */}
          <div className="routine-step">
            <div className="routine-step__num">2</div>
            <div className="routine-step__body">
              <div className="routine-step__head">
                <h3>연계 기출 15문제 실전 풀이</h3>
                <span className="routine-step__status">오늘 {step2DoneCount}/15</span>
              </div>
              <p className="routine-step__desc">
                오늘 학습할 핵심개념과 연결된 기출문제를 즉시 채점 모드로 점검합니다.
              </p>
              <button
                type="button"
                className="btn btn--outline btn--sm"
                disabled={dailyQuestions.length === 0}
                onClick={() =>
                  onStartDailyQuiz(dailyQuestions, `오늘의 연계 기출 ${dailyQuestions.length}제`)
                }
              >
                <ListChecks size={15} aria-hidden="true" />
                <span>연계 기출 {dailyQuestions.length || 15}제 풀기</span>
                <ArrowRight size={14} aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Step 3 */}
          <div className="routine-step">
            <div className="routine-step__num">3</div>
            <div className="routine-step__body">
              <div className="routine-step__head">
                <h3>이전 오답 복습하기</h3>
                <span className="routine-step__status">
                  {wrongQuestions.length > 0 ? `${wrongQuestions.length}문항 대기` : '모두 해결!'}
                </span>
              </div>
              <p className="routine-step__desc">
                틀렸던 문제를 다시 풀어 정답으로 전환하면 오답노트에서 자동으로 정리됩니다.
              </p>
              <button
                type="button"
                className="btn btn--outline btn--sm"
                disabled={wrongQuestions.length === 0}
                onClick={() => onStartWrongReview(wrongQuestions)}
              >
                <RotateCcw size={15} aria-hidden="true" />
                <span>
                  {wrongQuestions.length > 0
                    ? `오답 ${wrongQuestions.length}문항 복습`
                    : '복습할 오답 없음'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Subject Mastery Progress */}
      <section className="card">
        <div className="section-head">
          <h2 className="section-head__title">5과목 숙련도 & 합격선 현황</h2>
          <button type="button" className="btn btn--ghost btn--sm" onClick={onOpenCbtTab}>
            <span>실전 모의고사 →</span>
          </button>
        </div>

        <div className="mastery-list">
          {subjectStats.map(({ subj, doneConcepts, totalConcepts, conceptPct, solvedQs, qAccuracy }) => {
            const isDanger = qAccuracy !== null && qAccuracy < 40;
            const isPass = qAccuracy !== null && qAccuracy >= 60;
            return (
              <div key={subj.id} className="mastery-item">
                <div className="mastery-item__top">
                  <button
                    type="button"
                    className="mastery-item__title-btn"
                    onClick={() => onOpenSubjectConcepts(subj.id)}
                  >
                    <span
                      className="subj-pill"
                      style={{ '--subj-color': subj.accentColor } as React.CSSProperties}
                    >
                      {subj.shortLabel}
                    </span>
                    <span className="mastery-item__name">{subj.title}</span>
                  </button>
                  <div className="mastery-item__metrics">
                    <span className="metric-chip">
                      개념 {doneConcepts}/{totalConcepts} ({conceptPct}%)
                    </span>
                    {qAccuracy !== null ? (
                      <span
                        className={`metric-chip ${
                          isDanger
                            ? 'metric-chip--err'
                            : isPass
                              ? 'metric-chip--ok'
                              : 'metric-chip--warn'
                        }`}
                      >
                        정답률 {qAccuracy}%{isDanger ? ' · 과락주의' : ''}
                      </span>
                    ) : (
                      <span className="metric-chip">미응시</span>
                    )}
                  </div>
                </div>
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{
                      width: `${conceptPct}%`,
                      backgroundColor: subj.accentColor,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Collapsible Subject Quick TOC */}
      <details className="card home-toc-details">
        <summary className="home-toc-summary">
          <span>과목별 핵심요약 빠르게 펼치기 (1~5과목)</span>
          <ChevronDown size={17} aria-hidden="true" />
        </summary>
        <div className="home-toc-body">
          {SUBJECTS.map((subj) => {
            const list = concepts.filter((c) => c.subjectId === subj.id);
            return (
              <div key={subj.id} className="home-toc-subj">
                <button
                  type="button"
                  className="home-toc-subj__btn"
                  onClick={() => onOpenSubjectConcepts(subj.id)}
                >
                  <span>
                    <strong>{subj.shortLabel}</strong> {subj.title} ({subj.questionRange})
                  </span>
                  <span className="helper-text">{list.length}개 핵심</span>
                </button>
              </div>
            );
          })}
        </div>
      </details>
    </div>
  );
}
