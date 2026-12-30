import type { CoreConcept, ExamDataset } from '../types/study';

export interface LoadedStudyData {
  concepts: CoreConcept[];
  exams: ExamDataset;
  conceptsError: string | null;
  examsError: string | null;
}

export function resolveAssetUrl(path: string | undefined): string {
  if (!path) return '';
  if (/^(https?:|data:|blob:)/i.test(path)) return path;
  const base = import.meta.env.BASE_URL || './';
  const cleanPath = path.replace(/^\/+/, '');
  return `${base.endsWith('/') ? base : `${base}/`}${cleanPath}`;
}

async function fetchJsonSafe<T>(relativePath: string): Promise<{ data: T | null; error: string | null }> {
  try {
    const url = resolveAssetUrl(relativePath);
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) {
      if (res.status === 404) {
        return { data: null, error: '데이터 파일이 아직 생성되지 않았습니다.' };
      }
      return { data: null, error: `HTTP ${res.status} 오류` };
    }
    const text = await res.text();
    if (!text.trim()) {
      return { data: null, error: null };
    }
    const parsed = JSON.parse(text) as T;
    return { data: parsed, error: null };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : '데이터를 불러오지 못했습니다.',
    };
  }
}

export async function loadStudyData(): Promise<LoadedStudyData> {
  const [conceptsRes, examsRes] = await Promise.all([
    fetchJsonSafe<CoreConcept[]>('data/concepts.json'),
    fetchJsonSafe<ExamDataset>('data/exams.json'),
  ]);

  const concepts = Array.isArray(conceptsRes.data)
    ? [...conceptsRes.data].sort((a, b) => a.number - b.number)
    : [];

  const exams: ExamDataset =
    examsRes.data && Array.isArray(examsRes.data.rounds) && Array.isArray(examsRes.data.questions)
      ? examsRes.data
      : { rounds: [], questions: [] };

  return {
    concepts,
    exams,
    conceptsError: conceptsRes.error,
    examsError: examsRes.error,
  };
}
