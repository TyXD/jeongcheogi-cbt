import React from 'react';
import { BookOpen, CheckCircle2, ClipboardCheck, Home, XCircle } from 'lucide-react';
import type { AppTab, CoreConcept, ExamRound, SubjectId } from '../types/study';
import { SUBJECTS } from '../data/subjects';

interface SidebarNavProps {
  activeTab: AppTab;
  concepts: CoreConcept[];
  rounds: ExamRound[];
  completedConcepts: Set<string>;
  selectedConceptId: string | null;
  wrongCount: number;
  onSelectTab: (tab: AppTab) => void;
  onSelectConcept: (id: string) => void;
  onStartRound: (roundId: string) => void;
}

export function SidebarNav({
  activeTab,
  concepts,
  rounds,
  completedConcepts,
  selectedConceptId,
  wrongCount,
  onSelectTab,
  onSelectConcept,
  onStartRound,
}: SidebarNavProps) {
  return (
    <div className="sidebar-content">
      <div className="sidebar-nav-group">
        <button
          type="button"
          className={`sidebar-link ${activeTab === 'home' ? 'sidebar-link--active' : ''}`}
          onClick={() => onSelectTab('home')}
        >
          <Home size={16} aria-hidden="true" />
          <span>홈 데일리 코스</span>
        </button>
        <button
          type="button"
          className={`sidebar-link ${activeTab === 'concepts' ? 'sidebar-link--active' : ''}`}
          onClick={() => onSelectTab('concepts')}
        >
          <BookOpen size={16} aria-hidden="true" />
          <span>핵심요약집 ({concepts.length})</span>
        </button>
        <button
          type="button"
          className={`sidebar-link ${activeTab === 'cbt' ? 'sidebar-link--active' : ''}`}
          onClick={() => onSelectTab('cbt')}
        >
          <ClipboardCheck size={16} aria-hidden="true" />
          <span>실전 CBT 모의고사</span>
        </button>
        <button
          type="button"
          className={`sidebar-link ${activeTab === 'wrong' ? 'sidebar-link--active' : ''}`}
          onClick={() => onSelectTab('wrong')}
        >
          <XCircle size={16} aria-hidden="true" />
          <span>오답노트 · 북마크 ({wrongCount})</span>
        </button>
      </div>

      {rounds.length > 0 && (
        <div className="sidebar-section">
          <div className="sidebar-section__label">회차별 CBT 바로가기</div>
          <div className="sidebar-rounds">
            {rounds.map((r) => (
              <button
                key={r.id}
                type="button"
                className="sidebar-mini-btn"
                onClick={() => onStartRound(r.id)}
              >
                <span>{r.title}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="sidebar-section">
        <div className="sidebar-section__label">5과목 핵심요약 목차</div>
        <div className="sidebar-accordion">
          {SUBJECTS.map((subj) => {
            const list = concepts.filter((c) => c.subjectId === subj.id);
            const doneCount = list.filter((c) => completedConcepts.has(c.id)).length;
            return (
              <details key={subj.id} className="sidebar-subj-details">
                <summary className="sidebar-subj-summary">
                  <span className="sidebar-subj-title">
                    <strong>{subj.shortLabel}</strong> {subj.title}
                  </span>
                  <span className="sidebar-subj-count">
                    {doneCount}/{list.length}
                  </span>
                </summary>
                <div className="sidebar-concept-list">
                  {list.map((c) => {
                    const isDone = completedConcepts.has(c.id);
                    const isSelected = selectedConceptId === c.id && activeTab === 'concepts';
                    return (
                      <button
                        key={c.id}
                        type="button"
                        className={`sidebar-concept-item ${
                          isSelected ? 'sidebar-concept-item--active' : ''
                        }`}
                        onClick={() => onSelectConcept(c.id)}
                      >
                        <span className="sidebar-concept-num">
                          {String(c.number).padStart(3, '0')}
                        </span>
                        <span className="sidebar-concept-name">{c.title}</span>
                        {isDone && (
                          <CheckCircle2
                            size={13}
                            className="icon-ok"
                            aria-label="완료"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </details>
            );
          })}
        </div>
      </div>
    </div>
  );
}
