import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ClipboardCheck,
  Cloud,
  Home,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  XCircle,
} from 'lucide-react';
import type {
  AppTab,
  CoreConcept,
  ExamDataset,
  ExamQuestion,
  MockExamResult,
  SubjectId,
  UserStudyState,
} from './types/study';
import { loadStudyData } from './lib/dataLoader';
import {
  getTodayKey,
  loadLocalState,
  loadSupabaseConfig,
  mergeStudyStates,
  pullAndMergeCloudState,
  pushCloudState,
  saveLocalState,
  saveSupabaseConfig,
  type SupabaseRuntimeConfig,
} from './lib/sync';
import { PinGate } from './components/PinGate';
import { SyncModal } from './components/SyncModal';
import { SidebarNav } from './components/SidebarNav';
import { HomeDailyCourse } from './components/HomeDailyCourse';
import { ConceptStudybook } from './components/ConceptStudybook';
import { CbtExamView, type ActiveQuizSession } from './components/CbtExamView';
import { WrongAnswerView } from './components/WrongAnswerView';

const APP_PIN = ((import.meta.env.VITE_APP_PIN as string | undefined) || '').trim();
const PIN_SESSION_KEY = 'jeongcheogi_pin_unlocked';
const THEME_KEY = 'jeongcheogi_theme_v1';

export default function App() {
  const [pinUnlocked, setPinUnlocked] = useState<boolean>(() => {
    if (!APP_PIN) return true;
    try {
      return sessionStorage.getItem(PIN_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  });

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore
    }
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  const [loadingData, setLoadingData] = useState(true);
  const [concepts, setConcepts] = useState<CoreConcept[]>([]);
  const [exams, setExams] = useState<ExamDataset>({ rounds: [], questions: [] });

  const [studyState, setStudyState] = useState<UserStudyState>(() => loadLocalState());
  const [supaConfig, setSupaConfig] = useState<SupabaseRuntimeConfig>(() => loadSupabaseConfig());
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [syncStatus, setSyncStatus] = useState<string>(() =>
    loadSupabaseConfig().url ? '클라우드 연결 대기' : '로컬 저장 모드'
  );

  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [selectedConceptId, setSelectedConceptId] = useState<string | null>(null);
  const [conceptSubjectFilter, setConceptSubjectFilter] = useState<SubjectId | 'all'>('all');
  const [externalQuizSession, setExternalQuizSession] = useState<ActiveQuizSession | null>(null);

  const pushTimerRef = useRef<number | null>(null);

  // Apply theme attribute
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  // Load runtime JSON datasets
  useEffect(() => {
    let active = true;
    setLoadingData(true);
    loadStudyData().then((loaded) => {
      if (!active) return;
      setConcepts(loaded.concepts);
      setExams(loaded.exams);
      setLoadingData(false);
    });
    return () => {
      active = false;
    };
  }, []);

  // Auto-pull on initial load if syncCode & Supabase configured
  useEffect(() => {
    if (!studyState.syncCode || !supaConfig.url || !supaConfig.anonKey) return;
    pullAndMergeCloudState(studyState, supaConfig)
      .then(({ state, status }) => {
        setStudyState(state);
        setSyncStatus(status);
      })
      .catch((err) => {
        setSyncStatus(`동기화 오류: ${err instanceof Error ? err.message : '알 수 없음'}`);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist local state and debounce cloud push
  const updateStudyState = useCallback(
    (updater: (prev: UserStudyState) => UserStudyState) => {
      setStudyState((prev) => {
        const next: UserStudyState = {
          ...updater(prev),
          updatedAt: new Date().toISOString(),
        };
        saveLocalState(next);

        if (next.syncCode && supaConfig.url && supaConfig.anonKey) {
          if (pushTimerRef.current) window.clearTimeout(pushTimerRef.current);
          pushTimerRef.current = window.setTimeout(() => {
            pushCloudState(next, supaConfig)
              .then((ok) => {
                if (ok) setSyncStatus('자동 동기화됨');
              })
              .catch(() => {});
          }, 1200);
        }

        return next;
      });
    },
    [supaConfig]
  );

  const conceptsById = useMemo(() => new Map(concepts.map((c) => [c.id, c])), [concepts]);
  const completedConceptSet = useMemo(
    () => new Set(studyState.completedConcepts),
    [studyState.completedConcepts]
  );
  const bookmarkedConceptSet = useMemo(
    () => new Set(studyState.bookmarkedConcepts),
    [studyState.bookmarkedConcepts]
  );

  const wrongCount = useMemo(
    () => Object.values(studyState.questionAttempts).filter((a) => !a.isCorrect).length,
    [studyState.questionAttempts]
  );

  // Handlers
  const handleToggleConceptComplete = useCallback(
    (conceptId: string) => {
      const today = getTodayKey();
      updateStudyState((prev) => {
        const exists = prev.completedConcepts.includes(conceptId);
        const completedConcepts = exists
          ? prev.completedConcepts.filter((id) => id !== conceptId)
          : [...prev.completedConcepts, conceptId];

        const prevLog = prev.dailyLogs[today] || {
          conceptsRead: [],
          questionsSolved: [],
          completedCourse: false,
        };
        const conceptsRead = exists
          ? prevLog.conceptsRead
          : Array.from(new Set([...prevLog.conceptsRead, conceptId]));

        return {
          ...prev,
          completedConcepts,
          dailyLogs: {
            ...prev.dailyLogs,
            [today]: { ...prevLog, conceptsRead },
          },
        };
      });
    },
    [updateStudyState]
  );

  const handleToggleConceptBookmark = useCallback(
    (conceptId: string) => {
      updateStudyState((prev) => {
        const exists = prev.bookmarkedConcepts.includes(conceptId);
        return {
          ...prev,
          bookmarkedConcepts: exists
            ? prev.bookmarkedConcepts.filter((id) => id !== conceptId)
            : [...prev.bookmarkedConcepts, conceptId],
        };
      });
    },
    [updateStudyState]
  );

  const handleRecordAnswer = useCallback(
    (question: ExamQuestion, choice: 1 | 2 | 3 | 4) => {
      const today = getTodayKey();
      const isCorrect = choice === question.answer;
      updateStudyState((prev) => {
        const old = prev.questionAttempts[question.id];
        const nextAtt = {
          selectedChoice: choice,
          isCorrect,
          attempts: (old?.attempts || 0) + 1,
          wrongCount: (old?.wrongCount || 0) + (isCorrect ? 0 : 1),
          lastAnsweredAt: new Date().toISOString(),
          bookmarked: old?.bookmarked || false,
        };

        const prevLog = prev.dailyLogs[today] || {
          conceptsRead: [],
          questionsSolved: [],
          completedCourse: false,
        };
        const questionsSolved = Array.from(new Set([...prevLog.questionsSolved, question.id]));

        return {
          ...prev,
          questionAttempts: {
            ...prev.questionAttempts,
            [question.id]: nextAtt,
          },
          dailyLogs: {
            ...prev.dailyLogs,
            [today]: { ...prevLog, questionsSolved },
          },
        };
      });
    },
    [updateStudyState]
  );

  const handleToggleQuestionBookmark = useCallback(
    (questionId: string) => {
      updateStudyState((prev) => {
        const old = prev.questionAttempts[questionId];
        return {
          ...prev,
          questionAttempts: {
            ...prev.questionAttempts,
            [questionId]: old
              ? { ...old, bookmarked: !old.bookmarked }
              : {
                  selectedChoice: 0,
                  isCorrect: true,
                  attempts: 0,
                  wrongCount: 0,
                  lastAnsweredAt: new Date().toISOString(),
                  bookmarked: true,
                },
          },
        };
      });
    },
    [updateStudyState]
  );

  const handleSaveMockResult = useCallback(
    (result: MockExamResult) => {
      updateStudyState((prev) => ({
        ...prev,
        mockResults: [result, ...prev.mockResults].slice(0, 30),
      }));
    },
    [updateStudyState]
  );

  const handleOpenConcept = useCallback((conceptId: string) => {
    setSelectedConceptId(conceptId);
    setActiveTab('concepts');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleOpenQuestion = useCallback(
    (questionId: string) => {
      const q = exams.questions.find((item) => item.id === questionId);
      if (!q) return;
      setExternalQuizSession({
        title: `연계 기출 풀이 (${q.roundId} ${q.number}번)`,
        mode: 'instant',
        questions: [q],
        durationSec: 0,
      });
      setActiveTab('cbt');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [exams.questions]
  );

  const handleLaunchInstantQuiz = useCallback((questions: ExamQuestion[], title: string) => {
    if (!questions.length) return;
    setExternalQuizSession({
      title,
      mode: 'instant',
      questions,
      durationSec: 0,
    });
    setActiveTab('cbt');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleStartRoundFromSidebar = useCallback(
    (roundId: string) => {
      const round = exams.rounds.find((r) => r.id === roundId);
      const qs = exams.questions
        .filter((q) => q.roundId === roundId)
        .sort((a, b) => a.number - b.number);
      if (!qs.length) return;
      setExternalQuizSession({
        title: round ? round.title : roundId,
        mode: 'mock',
        roundId,
        questions: qs,
        durationSec: 150 * 60,
      });
      setActiveTab('cbt');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [exams.rounds, exams.questions]
  );

  const handleSaveAndSync = async (newSyncCode: string, newCfg: SupabaseRuntimeConfig) => {
    saveSupabaseConfig(newCfg);
    setSupaConfig(newCfg);
    const updatedLocal: UserStudyState = {
      ...studyState,
      syncCode: newSyncCode,
      updatedAt: new Date().toISOString(),
    };
    saveLocalState(updatedLocal);
    setStudyState(updatedLocal);

    try {
      const { state, status } = await pullAndMergeCloudState(updatedLocal, newCfg);
      setStudyState(state);
      setSyncStatus(status);
    } catch (err) {
      setSyncStatus(`동기화 실패: ${err instanceof Error ? err.message : '오류'}`);
    }
  };

  const handleImportState = (imported: UserStudyState) => {
    const merged = mergeStudyStates(studyState, imported);
    saveLocalState(merged);
    setStudyState(merged);
    setSyncStatus('백업 JSON 복원 완료');
  };

  // Optional PIN gate
  if (!pinUnlocked) {
    return (
      <PinGate
        expectedPin={APP_PIN}
        onUnlock={() => {
          try {
            sessionStorage.setItem(PIN_SESSION_KEY, '1');
          } catch {
            // ignore
          }
          setPinUnlocked(true);
        }}
      />
    );
  }

  return (
    <div className="app-shell">
      {/* Top Header */}
      <header className="top-header">
        <div className="top-header__inner">
          <div className="brand-title">
            <button
              type="button"
              className="icon-btn pc-sidebar-toggle-btn"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label={sidebarOpen ? '목차 사이드바 접기' : '목차 사이드바 열기'}
            >
              {sidebarOpen ? (
                <PanelLeftClose size={19} aria-hidden="true" />
              ) : (
                <PanelLeftOpen size={19} aria-hidden="true" />
              )}
            </button>
            <span className="brand-badge">정처기 필기</span>
            <span className="brand-name">정보처리기사 CBT</span>
          </div>

          <div className="header-actions">
            <button
              type="button"
              className="icon-btn"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              aria-label={theme === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환'}
            >
              {theme === 'dark' ? (
                <Sun size={19} aria-hidden="true" />
              ) : (
                <Moon size={19} aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              className="btn btn--outline btn--sm"
              onClick={() => setSyncModalOpen(true)}
            >
              <Cloud size={15} aria-hidden="true" />
              <span>{studyState.syncCode ? studyState.syncCode.split('#')[0] : '동기화'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace (PC Collapsible Left Sidebar + Content) */}
      <div className={`workspace-shell ${sidebarOpen ? 'workspace-shell--with-sidebar' : ''}`}>
        {sidebarOpen && (
          <aside className="pc-toc-sidebar" aria-label="과목 및 회차 탐색 사이드바">
            <div className="pc-toc-sidebar__inner">
              <div className="pc-toc-sidebar__header">
                <strong>학습 목차</strong>
                <span className="helper-text">
                  {studyState.completedConcepts.length}/{concepts.length}
                </span>
              </div>
              <div className="pc-toc-sidebar__scroll">
                <SidebarNav
                  activeTab={activeTab}
                  concepts={concepts}
                  rounds={exams.rounds}
                  completedConcepts={completedConceptSet}
                  selectedConceptId={selectedConceptId}
                  wrongCount={wrongCount}
                  onSelectTab={(tab) => {
                    setActiveTab(tab);
                    if (tab === 'concepts') setSelectedConceptId(null);
                  }}
                  onSelectConcept={handleOpenConcept}
                  onStartRound={handleStartRoundFromSidebar}
                />
              </div>
            </div>
          </aside>
        )}

        <main className="main-container">
          {loadingData ? (
            <section className="card empty-state">
              <p className="helper-text">학습 데이터를 불러오는 중입니다...</p>
            </section>
          ) : (
            <>
              {activeTab === 'home' && (
                <HomeDailyCourse
                  concepts={concepts}
                  exams={exams}
                  studyState={studyState}
                  onStartDailyConcepts={handleOpenConcept}
                  onStartDailyQuiz={handleLaunchInstantQuiz}
                  onStartWrongReview={(qs) =>
                    handleLaunchInstantQuiz(qs, `오답 복습 (${qs.length}문항)`)
                  }
                  onOpenSubjectConcepts={(subjId) => {
                    setConceptSubjectFilter(subjId);
                    setSelectedConceptId(null);
                    setActiveTab('concepts');
                  }}
                  onOpenCbtTab={() => setActiveTab('cbt')}
                />
              )}

              {activeTab === 'concepts' && (
                <ConceptStudybook
                  key={conceptSubjectFilter}
                  concepts={concepts}
                  questions={exams.questions}
                  selectedConceptId={selectedConceptId}
                  completedConcepts={completedConceptSet}
                  bookmarkedConcepts={bookmarkedConceptSet}
                  initialSubjectFilter={conceptSubjectFilter}
                  onSelectConcept={setSelectedConceptId}
                  onToggleComplete={handleToggleConceptComplete}
                  onToggleBookmark={handleToggleConceptBookmark}
                  onOpenQuestion={handleOpenQuestion}
                />
              )}

              {activeTab === 'cbt' && (
                <CbtExamView
                  exams={exams}
                  conceptsById={conceptsById}
                  questionAttempts={studyState.questionAttempts}
                  mockResults={studyState.mockResults}
                  externalSession={externalQuizSession}
                  onClearExternalSession={() => setExternalQuizSession(null)}
                  onRecordAnswer={handleRecordAnswer}
                  onToggleBookmark={handleToggleQuestionBookmark}
                  onSaveMockResult={handleSaveMockResult}
                  onOpenConcept={handleOpenConcept}
                />
              )}

              {activeTab === 'wrong' && (
                <WrongAnswerView
                  concepts={concepts}
                  exams={exams}
                  studyState={studyState}
                  onLaunchResolve={handleLaunchInstantQuiz}
                  onOpenConcept={handleOpenConcept}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Bottom Mobile Navigation */}
      <nav className="bottom-nav" aria-label="주요 학습 메뉴">
        <div className="bottom-nav__inner">
          <button
            type="button"
            className="nav-tab-btn"
            aria-current={activeTab === 'home' ? 'page' : undefined}
            onClick={() => setActiveTab('home')}
          >
            <Home size={20} aria-hidden="true" />
            <span>홈</span>
          </button>
          <button
            type="button"
            className="nav-tab-btn"
            aria-current={activeTab === 'concepts' ? 'page' : undefined}
            onClick={() => setActiveTab('concepts')}
          >
            <BookOpen size={20} aria-hidden="true" />
            <span>핵심노트</span>
          </button>
          <button
            type="button"
            className="nav-tab-btn"
            aria-current={activeTab === 'cbt' ? 'page' : undefined}
            onClick={() => setActiveTab('cbt')}
          >
            <ClipboardCheck size={20} aria-hidden="true" />
            <span>CBT 기출</span>
          </button>
          <button
            type="button"
            className="nav-tab-btn"
            aria-current={activeTab === 'wrong' ? 'page' : undefined}
            onClick={() => setActiveTab('wrong')}
          >
            <XCircle size={20} aria-hidden="true" />
            <span>오답·북마크</span>
          </button>
        </div>
      </nav>

      <SyncModal
        open={syncModalOpen}
        onClose={() => setSyncModalOpen(false)}
        studyState={studyState}
        supaConfig={supaConfig}
        syncStatus={syncStatus}
        onSaveAndSync={handleSaveAndSync}
        onImportState={handleImportState}
      />
    </div>
  );
}
