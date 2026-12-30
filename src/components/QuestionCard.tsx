import React, { useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  BookOpen,
  CheckCircle2,
  Lightbulb,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import type { CoreConcept, ExamQuestion, ExamRound } from '../types/study';
import { getSubjectMeta } from '../data/subjects';
import { resolveAssetUrl } from '../lib/dataLoader';
import { CodeBlock } from './CodeBlock';
import { ResponsiveTable } from './ResponsiveTable';
import { LightDismissDialog } from './LightDismissDialog';

const CHOICE_CIRCLES = ['①', '②', '③', '④'] as const;

interface QuestionCardProps {
  question: ExamQuestion;
  round?: ExamRound;
  selectedChoice: number | null;
  showResult: boolean;
  bookmarked: boolean;
  conceptsById: Map<string, CoreConcept>;
  onSelectChoice: (choice: 1 | 2 | 3 | 4) => void;
  onToggleBookmark: () => void;
  onOpenConcept: (conceptId: string) => void;
}

export function QuestionCard({
  question,
  round,
  selectedChoice,
  showResult,
  bookmarked,
  conceptsById,
  onSelectChoice,
  onToggleBookmark,
  onOpenConcept,
}: QuestionCardProps) {
  const [zoomOpen, setZoomOpen] = useState(false);
  const subject = getSubjectMeta(question.subjectId);
  const imageSrc = resolveAssetUrl(question.imageUrl);
  const isCorrect = selectedChoice !== null && selectedChoice === question.answer;

  const linkedConcepts = (question.linkedConceptIds || [])
    .map((id) => conceptsById.get(id))
    .filter((c): c is CoreConcept => Boolean(c));

  return (
    <article className="card question-card">
      <header className="question-card__header">
        <div className="question-card__badges">
          <span
            className="subj-pill"
            style={{ '--subj-color': subject.accentColor } as React.CSSProperties}
          >
            {subject.shortLabel} · {subject.title}
          </span>
          <span className="meta-pill">
            {round ? round.title : question.roundId} · {question.number}번
          </span>
        </div>
        <button
          type="button"
          className={`icon-btn ${bookmarked ? 'icon-btn--bookmarked' : ''}`}
          onClick={onToggleBookmark}
          aria-label={bookmarked ? '북마크 해제' : '북마크 추가'}
          aria-pressed={bookmarked}
        >
          {bookmarked ? (
            <BookmarkCheck size={20} aria-hidden="true" />
          ) : (
            <Bookmark size={20} aria-hidden="true" />
          )}
        </button>
      </header>

      <div className="question-card__stem">
        <span className="question-card__num">Q{question.number}.</span>
        <p className="question-card__text">{question.questionText}</p>
      </div>

      {question.codeSnippet && (
        <CodeBlock
          language={question.codeSnippet.language}
          code={question.codeSnippet.code}
        />
      )}

      {question.tableData && (
        <ResponsiveTable table={question.tableData} defaultCaption="문제 제시 표" />
      )}

      {imageSrc && (
        <div className="question-image-box">
          <button
            type="button"
            className="question-image-btn"
            onClick={() => setZoomOpen(true)}
            aria-label="문제 이미지 확대 보기"
          >
            <img src={imageSrc} alt={`${question.number}번 문제 그림`} loading="lazy" />
            <span className="question-image-zoom-badge">
              <ZoomIn size={14} aria-hidden="true" />
              <span>터치하여 확대</span>
            </span>
          </button>
        </div>
      )}

      <div className="choices-list" role="radiogroup" aria-label={`${question.number}번 선택지`}>
        {question.choices.map((choiceText, idx) => {
          const choiceNum = (idx + 1) as 1 | 2 | 3 | 4;
          const isSelected = selectedChoice === choiceNum;
          const isRightAnswer = question.answer === choiceNum;

          let stateClass = '';
          if (showResult) {
            if (isRightAnswer) stateClass = 'choice-btn--correct';
            else if (isSelected && !isRightAnswer) stateClass = 'choice-btn--wrong';
          } else if (isSelected) {
            stateClass = 'choice-btn--selected';
          }

          return (
            <button
              key={choiceNum}
              type="button"
              role="radio"
              aria-checked={isSelected}
              className={`choice-btn ${stateClass}`}
              onClick={() => onSelectChoice(choiceNum)}
            >
              <span className="choice-btn__circle" aria-hidden="true">
                {CHOICE_CIRCLES[idx]}
              </span>
              <span className="choice-btn__text">{choiceText}</span>
              {showResult && isRightAnswer && (
                <CheckCircle2
                  size={18}
                  className="choice-btn__icon choice-btn__icon--ok"
                  aria-label="정답"
                />
              )}
              {showResult && isSelected && !isRightAnswer && (
                <XCircle
                  size={18}
                  className="choice-btn__icon choice-btn__icon--err"
                  aria-label="선택한 오답"
                />
              )}
            </button>
          );
        })}
      </div>

      {showResult && (
        <section className="explanation-panel" aria-label="정답 및 해설">
          <div
            className={`verdict-banner ${
              selectedChoice === null
                ? 'verdict-banner--neutral'
                : isCorrect
                  ? 'verdict-banner--ok'
                  : 'verdict-banner--err'
            }`}
          >
            {selectedChoice === null ? (
              <span>정답: {CHOICE_CIRCLES[question.answer - 1]} (미응답)</span>
            ) : isCorrect ? (
              <>
                <CheckCircle2 size={18} aria-hidden="true" />
                <span>정답입니다! ({CHOICE_CIRCLES[question.answer - 1]})</span>
              </>
            ) : (
              <>
                <XCircle size={18} aria-hidden="true" />
                <span>
                  오답입니다 · 선택 {CHOICE_CIRCLES[selectedChoice - 1]} / 정답{' '}
                  {CHOICE_CIRCLES[question.answer - 1]}
                </span>
              </>
            )}
          </div>

          {question.clue && (
            <div className="clue-box">
              <div className="clue-box__label">
                <Lightbulb size={15} aria-hidden="true" />
                <span>핵심 단서</span>
              </div>
              <p className="clue-box__text">{question.clue}</p>
            </div>
          )}

          {question.originalExplanation && (
            <div className="orig-exp-box">
              <h4 className="exp-subhead">기출 해설</h4>
              <p className="orig-exp-box__text">{question.originalExplanation}</p>
            </div>
          )}

          {question.choiceAnalyses?.length > 0 && (
            <div className="distractor-box">
              <h4 className="exp-subhead">4선지 오답 해부</h4>
              <ul className="distractor-list">
                {question.choiceAnalyses.map((analysis, idx) => {
                  const isAns = idx === question.answer - 1;
                  return (
                    <li
                      key={idx}
                      className={`distractor-item ${isAns ? 'distractor-item--answer' : ''}`}
                    >
                      <span className="distractor-item__num">{CHOICE_CIRCLES[idx]}</span>
                      <span className="distractor-item__text">
                        {isAns && !analysis.includes('[정답]') && (
                          <strong className="ans-tag">[정답] </strong>
                        )}
                        {analysis}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {linkedConcepts.length > 0 && (
            <div className="linked-concepts-box">
              <h4 className="exp-subhead">연계 핵심개념 바로가기</h4>
              <div className="linked-concepts-list">
                {linkedConcepts.map((concept) => (
                  <button
                    key={concept.id}
                    type="button"
                    className="linked-concept-chip"
                    onClick={() => onOpenConcept(concept.id)}
                  >
                    <BookOpen size={14} aria-hidden="true" />
                    <span>
                      핵심 {String(concept.number).padStart(3, '0')} · {concept.title}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      <LightDismissDialog
        open={zoomOpen}
        onClose={() => setZoomOpen(false)}
        title={`${question.number}번 문제 이미지 확대`}
        wide
      >
        <div className="zoom-img-wrap">
          {imageSrc && <img src={imageSrc} alt={`${question.number}번 문제 확대 이미지`} />}
        </div>
      </LightDismissDialog>
    </article>
  );
}
