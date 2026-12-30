import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Grid3x3,
  Play,
  RotateCcw,
  Send,
  XCircle,
} from 'lucide-react';
import type {
  CoreConcept,
  ExamDataset,
  ExamQuestion,
  MockExamResult,
  QuestionAttempt,
  SubjectId,
} from '../types/study';
import { SUBJECTS, getSubjectMeta } from '../data/subjects';
import { QuestionCard } from './QuestionCard';

export interface ActiveQuizSession {
  title: string;
  mode: 'mock' | 'instant';
  roundId?: string;
  questions: ExamQuestion[];
  durationSec: number; // 9000 for 150-min CBT mock
}

interface CbtExamViewProps {
  exams: ExamDataset;
  conceptsById: Map<string, CoreConcept>;
  questionAttempts: Record<string, QuestionAttempt>;
  mockResults: MockExamResult[];
  externalSession: ActiveQuizSession | null;
  onClearExternalSession: () => void;
  onRecordAnswer: (question: ExamQuestion, choice: 1 | 2 | 3 | 4) => void;
  onToggleBookmark: (questionId: string) => void;
  onSaveMockResult: (result: MockExamResult) => void;
  onOpenConcept: (conceptId: string) => void;
}

function formatTimer(sec: number): string {
  const clamped = Math.max(0, sec);
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = clamped % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function CbtExamView({
  exams,
  conceptsById,
  questionAttempts,
  mockResults,
  externalSession,
  onClearExternalSession,
  onRecordAnswer,
  onToggleBookmark,
  onSaveMockResult,
  onOpenConcept,
}: CbtExamViewProps) {
  const [session, setSession] = useState<ActiveQuizSession | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, 1 | 2 | 3 | 4>>({});
  const [remainingSec, setRemainingSec] = useState(9000);
  const [submittedResult, setSubmittedResult] = useState<MockExamResult | null>(null);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'wrong'>('all');
  const [showJumpGrid, setShowJumpGrid] = useState(false);
  const [selectedMode, setSelectedMode] = useState<'mock' | 'instant'>('mock');

  const roundsById = useMemo(() => {
    const map = new Map(exams.rounds.map((r) => [r.id, r]));
    return map;
  }, [exams.rounds]);

  // Sync external session (from Home Daily Course, Wrong-Answer Note, or Linked Concept)
  useEffect(() => {
    if (externalSession) {
      setSession(externalSession);
      setCurrentIdx(0);
      setAnswers({});
      setRemainingSec(externalSession.durationSec);
      setSubmittedResult(null);
      setReviewFilter('all');
      setShowJumpGrid(false);
    }
  }, [externalSession]);

  // Countdown timer for mock mode
  useEffect(() => {
    if (!session || session.mode !== 'mock' || submittedResult) return;
    const timer = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [session, submittedResult]);

  // Auto-submit when timer hits 0
  useEffect(() => {
    if (session && session.mode === 'mock' && !submittedResult && remainingSec === 0) {
      handleSubmitMock();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remainingSec]);

  const startRoundSession = (roundId: string, mode: 'mock' | 'instant') => {
    const round = roundsById.get(roundId);
    const qs = exams.questions
      .filter((q) => q.roundId === roundId)
      .sort((a, b) => a.number - b.number);
    if (!qs.length) return;
    onClearExternalSession();
    setSession({
      title: round ? round.title : roundId,
      mode,
      roundId,
      questions: qs,
      durationSec: 150 * 60, // 150 minutes
    });
    setCurrentIdx(0);
    setAnswers({});
    setRemainingSec(150 * 60);
    setSubmittedResult(null);
    setReviewFilter('all');
    setShowJumpGrid(false);
  };

  const startSubjectSession = (subjectId: SubjectId) => {
    const subj = getSubjectMeta(subjectId);
    const qs = exams.questions.filter((q) => q.subjectId === subjectId);
    if (!qs.length) return;
    onClearExternalSession();
    setSession({
      title: `${subj.shortLabel} ${subj.title} 집중 풀이`,
      mode: 'instant',
      questions: qs,
      durationSec: 0,
    });
    setCurrentIdx(0);
    setAnswers({});
    setSubmittedResult(null);
    setReviewFilter('all');
    setShowJumpGrid(false);
  };

  const handleSelectChoice = (q: ExamQuestion, choice: 1 | 2 | 3 | 4) => {
    if (submittedResult) return;
    if (session?.mode === 'instant' && answers[q.id] !== undefined) {
      // Already graded in instant mode; allow viewing only
      return;
    }
    setAnswers((prev) => ({ ...prev, [q.id]: choice }));
    if (session?.mode === 'instant') {
      onRecordAnswer(q, choice);
    }
  };

  const handleSubmitMock = () => {
    if (!session) return;
    const subjectScores = {} as MockExamResult['subjectScores'];
    for (const subj of SUBJECTS) {
      subjectScores[subj.id] = { correct: 0, total: 0, score: 0, failed: false };
    }

    let correctCount = 0;
    for (const q of session.questions) {
      const selected = answers[q.id];
      const isCorrect = selected === q.answer;
      if (isCorrect) correctCount += 1;

      const bucket = subjectScores[q.subjectId];
      if (bucket) {
        bucket.total += 1;
        if (isCorrect) bucket.correct += 1;
      }

      if (selected) {
        onRecordAnswer(q, selected);
      }
    }

    let anySubjectFailed = false;
    let scoredSubjects = 0;
    let sumSubjectScore = 0;

    for (const subj of SUBJECTS) {
      const b = subjectScores[subj.id];
      if (b.total > 0) {
        b.score = Math.round((b.correct / b.total) * 100);
        b.failed = b.score < 40;
        if (b.failed) anySubjectFailed = true;
        sumSubjectScore += b.score;
        scoredSubjects += 1;
      }
    }

    const averageScore =
      scoredSubjects > 0
        ? Math.round((sumSubjectScore / scoredSubjects) * 10) / 10
        : Math.round((correctCount / Math.max(1, session.questions.length)) * 100);

    const passed = !anySubjectFailed && averageScore >= 60;
    const result: MockExamResult = {
      id: `mock-${Date.now()}`,
      roundId: session.roundId || 'custom',
      roundTitle: session.title,
      completedAt: new Date().toISOString(),
      elapsedSec: Math.max(0, session.durationSec - remainingSec),
      totalQuestions: session.questions.length,
      correctCount,
      averageScore,
      subjectScores,
      passed,
      answers: { ...answers },
    };

    setSubmittedResult(result);
    onSaveMockResult(result);
    setCurrentIdx(0);
    setReviewFilter('all');
  };

  const exitSession = () => {
    setSession(null);
    setSubmittedResult(null);
    onClearExternalSession();
  };

  if (exams.questions.length === 0) {
    return (
      <section className="card empty-state">
        <h2>기출문제 데이터를 준비 중입니다</h2>
        <p className="helper-text">
          <code>public/data/exams.json</code> 파일이 생성되면 회차별 실전 CBT 모의고사와 과목별
          기출 풀이를 시작할 수 있습니다.
        </p>
      </section>
    );
  }

  // Lobby View (when no active session)
  if (!session) {
    return (
      <div className="cbt-lobby">
        <section className="card">
          <div className="section-head">
            <h2 className="section-head__title">실전 CBT 모의고사</h2>
            <div className="mode-toggle-pills" role="group" aria-label="풀이 모드 선택">
              <button
                type="button"
                className={`filter-pill ${selectedMode === 'mock' ? 'filter-pill--active' : ''}`}
                onClick={() => setSelectedMode('mock')}
              >
                150분 실전 타이머
              </button>
              <button
                type="button"
                className={`filter-pill ${selectedMode === 'instant' ? 'filter-pill--active' : ''}`}
                onClick={() => setSelectedMode('instant')}
              >
                즉시 채점 학습
              </button>
            </div>
          </div>

          <p className="helper-text">
            {selectedMode === 'mock'
              ? '실제 시험과 동일하게 100문항 150분 타이머로 풀고 제출 시 과목별 과락(40점 미만) 및 평균 60점 합격 여부를 판정합니다.'
              : '한 문제를 선택할 때마다 즉시 정답과 4선지 오답 해설, 연계 핵심개념을 확인하며 학습합니다.'}
          </p>

          <div className="rounds-grid">
            {exams.rounds.map((round) => {
              const count = exams.questions.filter((q) => q.roundId === round.id).length;
              return (
                <div key={round.id} className="round-card">
                  <div className="round-card__info">
                    <span className="round-card__badge">{round.year}년 {round.round}회</span>
                    <h3 className="round-card__title">{round.title}</h3>
                    <span className="round-card__meta">총 {count}문항 · 150분</span>
                  </div>
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={() => startRoundSession(round.id, selectedMode)}
                    disabled={count === 0}
                  >
                    <Play size={15} aria-hidden="true" />
                    <span>시작</span>
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        <section className="card">
          <h2 className="section-head__title">과목별 집중 기출 풀이</h2>
          <p className="helper-text">
            약한 과목만 골라 즉시 채점 모드로 집중 연습할 수 있습니다.
          </p>
          <div className="subject-practice-grid">
            {SUBJECTS.map((s) => {
              const count = exams.questions.filter((q) => q.subjectId === s.id).length;
              return (
                <button
                  key={s.id}
                  type="button"
                  className="subject-practice-btn"
                  onClick={() => startSubjectSession(s.id)}
                  disabled={count === 0}
                >
                  <span
                    className="subj-pill"
                    style={{ '--subj-color': s.accentColor } as React.CSSProperties}
                  >
                    {s.shortLabel}
                  </span>
                  <span className="subject-practice-btn__title">{s.title}</span>
                  <span className="subject-practice-btn__count">{count}문항</span>
                </button>
              );
            })}
          </div>
        </section>

        {mockResults.length > 0 && (
          <section className="card">
            <h2 className="section-head__title">최근 모의고사 성적표</h2>
            <div className="mock-history-list">
              {mockResults.slice(0, 5).map((res) => (
                <div key={res.id} className="mock-history-item">
                  <div>
                    <div className="mock-history-item__title">{res.roundTitle}</div>
                    <div className="mock-history-item__meta">
                      {new Date(res.completedAt).toLocaleDateString('ko-KR')} · {res.correctCount}/
                      {res.totalQuestions}문항 · 평균 {res.averageScore}점
                    </div>
                  </div>
                  <span
                    className={`pass-badge ${res.passed ? 'pass-badge--ok' : 'pass-badge--fail'}`}
                  >
                    {res.passed ? '합격' : '불합격'}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  // Active Session (or Post-Submission Report + Review)
  const visibleQuestions =
    submittedResult && reviewFilter === 'wrong'
      ? session.questions.filter((q) => submittedResult.answers[q.id] !== q.answer)
      : session.questions;

  const safeIdx = Math.min(currentIdx, Math.max(0, visibleQuestions.length - 1));
  const currentQ = visibleQuestions[safeIdx];
  const answeredCount = Object.keys(answers).length;

  return (
    <div className="cbt-active-view">
      {/* Top Session Control Bar */}
      <div className="cbt-topbar card">
        <div className="cbt-topbar__left">
          <button type="button" className="btn btn--ghost btn--sm" onClick={exitSession}>
            <ChevronLeft size={16} aria-hidden="true" />
            <span>나가기</span>
          </button>
          <span className="cbt-topbar__title">{session.title}</span>
        </div>

        <div className="cbt-topbar__right">
          {session.mode === 'mock' && !submittedResult && (
            <span
              className={`timer-badge ${remainingSec <= 600 ? 'timer-badge--urgent' : ''}`}
              aria-label="남은 시험 시간"
            >
              <Clock size={14} aria-hidden="true" />
              <span>{formatTimer(remainingSec)}</span>
            </span>
          )}

          <button
            type="button"
            className="btn btn--outline btn--sm"
            onClick={() => setShowJumpGrid((v) => !v)}
            aria-expanded={showJumpGrid}
          >
            <Grid3x3 size={15} aria-hidden="true" />
            <span>
              {safeIdx + 1}/{visibleQuestions.length}
            </span>
          </button>

          {session.mode === 'mock' && !submittedResult && (
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => {
                const unanswered = session.questions.length - answeredCount;
                const msg =
                  unanswered > 0
                    ? `아직 풀지 않은 문제가 ${unanswered}문항 있습니다. 지금 제출하고 채점할까요?`
                    : '모든 문항을 입력했습니다. 답안을 제출하고 채점할까요?';
                if (window.confirm(msg)) {
                  handleSubmitMock();
                }
              }}
            >
              <Send size={14} aria-hidden="true" />
              <span>제출</span>
            </button>
          )}
        </div>
      </div>

      {/* Pass/Fail Report Card (after mock submission) */}
      {submittedResult && (
        <section className="card report-card" aria-label="모의고사 합격 판정 리포트">
          <div
            className={`report-verdict ${
              submittedResult.passed ? 'report-verdict--pass' : 'report-verdict--fail'
            }`}
          >
            <div className="report-verdict__icon">
              {submittedResult.passed ? (
                <Award size={28} aria-hidden="true" />
              ) : (
                <AlertTriangle size={28} aria-hidden="true" />
              )}
            </div>
            <div>
              <h2 className="report-verdict__title">
                {submittedResult.passed ? '합격 기준 통과!' : '불합격 (재도전 필요)'}
              </h2>
              <p className="report-verdict__desc">
                평균 <strong>{submittedResult.averageScore}점</strong> (합격선 60점) · 정답{' '}
                {submittedResult.correctCount}/{submittedResult.totalQuestions}문항 · 소요시간{' '}
                {formatTimer(submittedResult.elapsedSec)}
              </p>
            </div>
          </div>

          <div className="subject-scores-grid">
            {SUBJECTS.map((subj) => {
              const sc = submittedResult.subjectScores[subj.id];
              if (!sc || sc.total === 0) return null;
              return (
                <div
                  key={subj.id}
                  className={`subject-score-row ${sc.failed ? 'subject-score-row--fail' : ''}`}
                >
                  <div className="subject-score-row__head">
                    <span>
                      <strong>{subj.shortLabel}</strong> {subj.title}
                    </span>
                    <span className="subject-score-row__val">
                      {sc.score}점 ({sc.correct}/{sc.total})
                      {sc.failed && <strong className="fail-pill">과락</strong>}
                    </span>
                  </div>
                  <div className="score-bar-track">
                    <div
                      className={`score-bar-fill ${sc.failed ? 'score-bar-fill--fail' : sc.score >= 60 ? 'score-bar-fill--ok' : 'score-bar-fill--warn'}`}
                      style={{ width: `${sc.score}%` }}
                    />
                    <span className="score-bar-marker score-bar-marker--40" title="과락선 40점" />
                    <span className="score-bar-marker score-bar-marker--60" title="합격선 60점" />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="report-actions">
            <button
              type="button"
              className={`btn btn--sm ${reviewFilter === 'wrong' ? 'btn--primary' : 'btn--outline'}`}
              onClick={() => {
                setReviewFilter('wrong');
                setCurrentIdx(0);
              }}
            >
              <XCircle size={15} aria-hidden="true" />
              <span>
                틀린 문제만 해설 ({submittedResult.totalQuestions - submittedResult.correctCount})
              </span>
            </button>
            <button
              type="button"
              className={`btn btn--sm ${reviewFilter === 'all' ? 'btn--primary' : 'btn--outline'}`}
              onClick={() => {
                setReviewFilter('all');
                setCurrentIdx(0);
              }}
            >
              <CheckCircle2 size={15} aria-hidden="true" />
              <span>전체 문제 해설</span>
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => {
                setAnswers({});
                setSubmittedResult(null);
                setRemainingSec(session.durationSec);
                setCurrentIdx(0);
              }}
            >
              <RotateCcw size={15} aria-hidden="true" />
              <span>다시 풀기</span>
            </button>
          </div>
        </section>
      )}

      {/* Question Number Jump Grid */}
      {showJumpGrid && (
        <section className="card jump-grid-card" aria-label="문항 번호 이동 격자">
          <div className="jump-grid-header">
            <span>문항 번호 바로가기 (응답 {answeredCount}/{session.questions.length})</span>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => setShowJumpGrid(false)}
            >
              접기
            </button>
          </div>
          <div className="jump-grid">
            {visibleQuestions.map((q, idx) => {
              const sel = answers[q.id];
              const isGraded = Boolean(submittedResult) || (session.mode === 'instant' && sel !== undefined);
              let cls = 'jump-cell';
              if (idx === safeIdx) cls += ' jump-cell--current';
              if (isGraded) {
                cls += sel === q.answer ? ' jump-cell--ok' : ' jump-cell--err';
              } else if (sel !== undefined) {
                cls += ' jump-cell--answered';
              }
              return (
                <button
                  key={q.id}
                  type="button"
                  className={cls}
                  onClick={() => {
                    setCurrentIdx(idx);
                    setShowJumpGrid(false);
                  }}
                >
                  {q.number}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Current Question Card */}
      {currentQ ? (
        <>
          <QuestionCard
            question={currentQ}
            round={roundsById.get(currentQ.roundId)}
            selectedChoice={answers[currentQ.id] ?? null}
            showResult={
              Boolean(submittedResult) ||
              (session.mode === 'instant' && answers[currentQ.id] !== undefined)
            }
            bookmarked={Boolean(questionAttempts[currentQ.id]?.bookmarked)}
            conceptsById={conceptsById}
            onSelectChoice={(choice) => handleSelectChoice(currentQ, choice)}
            onToggleBookmark={() => onToggleBookmark(currentQ.id)}
            onOpenConcept={onOpenConcept}
          />

          <div className="question-nav-bar">
            <button
              type="button"
              className="btn btn--outline"
              disabled={safeIdx === 0}
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
            >
              <ChevronLeft size={17} aria-hidden="true" />
              <span>이전 문제</span>
            </button>
            <span className="question-nav-bar__pos">
              {safeIdx + 1} / {visibleQuestions.length}
            </span>
            <button
              type="button"
              className="btn btn--primary"
              disabled={safeIdx >= visibleQuestions.length - 1}
              onClick={() => setCurrentIdx((i) => Math.min(visibleQuestions.length - 1, i + 1))}
            >
              <span>다음 문제</span>
              <ChevronRight size={17} aria-hidden="true" />
            </button>
          </div>
        </>
      ) : (
        <section className="card empty-state">
          <p className="helper-text">표시할 문항이 없습니다. (모든 문제를 맞혔습니다!)</p>
        </section>
      )}
    </div>
  );
}
