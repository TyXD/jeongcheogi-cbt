export type SubjectId =
  | 'subj-1-sw-design'
  | 'subj-2-sw-dev'
  | 'subj-3-db'
  | 'subj-4-lang'
  | 'subj-5-is-mgmt';

export interface SubjectMeta {
  id: SubjectId;
  order: number;
  shortLabel: string;
  title: string;
  questionRange: string;
  accentColor: string;
}

export interface ConceptTable {
  caption?: string;
  headers: string[];
  rows: string[][];
}

export interface CodeExample {
  language: string;
  title?: string;
  code: string;
}

export interface ConceptSupplement {
  explanation: string;
  memoryTip?: string;
  examTrap?: string;
}

export interface CoreConcept {
  id: string;
  number: number;
  subjectId: SubjectId;
  title: string;
  examAppearances: string[];
  importanceStars: 1 | 2 | 3 | 4 | 5;
  summary: string;
  bullets: string[];
  tables?: ConceptTable[];
  codeExamples?: CodeExample[];
  imageUrls?: string[];
  keywords?: string[];
  supplement?: ConceptSupplement;
  pageNumber: number;
}

export interface ExamRound {
  id: string;
  title: string;
  year: number;
  round: number;
  totalQuestions: number;
}

export interface ExamQuestion {
  id: string;
  roundId: string;
  number: number;
  subjectId: SubjectId;
  questionText: string;
  codeSnippet?: {
    language: string;
    code: string;
  };
  tableData?: {
    headers: string[];
    rows: string[][];
  };
  imageUrl?: string;
  choices: [string, string, string, string];
  answer: 1 | 2 | 3 | 4;
  clue: string;
  originalExplanation: string;
  choiceAnalyses: [string, string, string, string];
  linkedConceptIds: string[];
}

export interface ExamDataset {
  rounds: ExamRound[];
  questions: ExamQuestion[];
}

export interface QuestionAttempt {
  selectedChoice: number;
  isCorrect: boolean;
  attempts: number;
  wrongCount: number;
  lastAnsweredAt: string;
  bookmarked: boolean;
}

export interface MockExamResult {
  id: string;
  roundId: string;
  roundTitle: string;
  completedAt: string;
  elapsedSec: number;
  totalQuestions: number;
  correctCount: number;
  averageScore: number;
  subjectScores: Record<SubjectId, { correct: number; total: number; score: number; failed: boolean }>;
  passed: boolean;
  answers: Record<string, number>;
}

export interface DailyLog {
  conceptsRead: string[];
  questionsSolved: string[];
  completedCourse: boolean;
}

export interface UserStudyState {
  syncCode: string;
  completedConcepts: string[];
  bookmarkedConcepts: string[];
  questionAttempts: Record<string, QuestionAttempt>;
  mockResults: MockExamResult[];
  dailyLogs: Record<string, DailyLog>;
  updatedAt: string;
}

export type AppTab = 'home' | 'concepts' | 'cbt' | 'wrong';
