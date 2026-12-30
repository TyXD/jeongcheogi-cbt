import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { UserStudyState, QuestionAttempt, MockExamResult } from '../types/study';

const STORAGE_STATE_KEY = 'jeongcheogi_cbt_state_v1';
const STORAGE_SUPA_CFG_KEY = 'jeongcheogi_cbt_supa_cfg_v1';

export interface SupabaseRuntimeConfig {
  url: string;
  anonKey: string;
}

export function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDefaultStudyState(): UserStudyState {
  return {
    syncCode: '',
    completedConcepts: [],
    bookmarkedConcepts: [],
    questionAttempts: {},
    mockResults: [],
    dailyLogs: {},
    updatedAt: new Date().toISOString(),
  };
}

export function loadLocalState(): UserStudyState {
  try {
    const raw = localStorage.getItem(STORAGE_STATE_KEY);
    if (!raw) return getDefaultStudyState();
    const parsed = JSON.parse(raw) as Partial<UserStudyState>;
    return {
      ...getDefaultStudyState(),
      ...parsed,
      completedConcepts: Array.isArray(parsed.completedConcepts) ? parsed.completedConcepts : [],
      bookmarkedConcepts: Array.isArray(parsed.bookmarkedConcepts) ? parsed.bookmarkedConcepts : [],
      questionAttempts: parsed.questionAttempts || {},
      mockResults: Array.isArray(parsed.mockResults) ? parsed.mockResults : [],
      dailyLogs: parsed.dailyLogs || {},
    };
  } catch {
    return getDefaultStudyState();
  }
}

export function saveLocalState(state: UserStudyState): void {
  try {
    localStorage.setItem(STORAGE_STATE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSupabaseConfig(): SupabaseRuntimeConfig {
  const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || '';
  const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || '';
  try {
    const saved = localStorage.getItem(STORAGE_SUPA_CFG_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<SupabaseRuntimeConfig>;
      return {
        url: (parsed.url || envUrl).trim(),
        anonKey: (parsed.anonKey || envKey).trim(),
      };
    }
  } catch {
    // Ignore parse errors
  }
  return { url: envUrl.trim(), anonKey: envKey.trim() };
}

export function saveSupabaseConfig(cfg: SupabaseRuntimeConfig): void {
  try {
    localStorage.setItem(STORAGE_SUPA_CFG_KEY, JSON.stringify(cfg));
  } catch {
    // Ignore storage errors
  }
}

function getClient(cfg: SupabaseRuntimeConfig): SupabaseClient | null {
  if (!cfg.url || !cfg.anonKey) return null;
  try {
    return createClient(cfg.url, cfg.anonKey, {
      auth: { persistSession: false },
    });
  } catch {
    return null;
  }
}

export async function hashSyncCode(rawCode: string): Promise<string> {
  const normalized = rawCode.trim().toLowerCase();
  const enc = new TextEncoder().encode(`jeongcheogi-cbt-v1:${normalized}`);
  const digest = await crypto.subtle.digest('SHA-256', enc);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function mergeStudyStates(local: UserStudyState, remote: UserStudyState): UserStudyState {
  const completedConcepts = Array.from(
    new Set([...(local.completedConcepts || []), ...(remote.completedConcepts || [])])
  );
  const bookmarkedConcepts = Array.from(
    new Set([...(local.bookmarkedConcepts || []), ...(remote.bookmarkedConcepts || [])])
  );

  const questionAttempts: Record<string, QuestionAttempt> = { ...(remote.questionAttempts || {}) };
  for (const [qid, lAtt] of Object.entries(local.questionAttempts || {})) {
    const rAtt = questionAttempts[qid];
    if (!rAtt) {
      questionAttempts[qid] = lAtt;
    } else {
      const lTime = Date.parse(lAtt.lastAnsweredAt || '0') || 0;
      const rTime = Date.parse(rAtt.lastAnsweredAt || '0') || 0;
      const newer = lTime >= rTime ? lAtt : rAtt;
      questionAttempts[qid] = {
        ...newer,
        attempts: Math.max(lAtt.attempts, rAtt.attempts),
        wrongCount: Math.max(lAtt.wrongCount, rAtt.wrongCount),
        bookmarked: lTime >= rTime ? lAtt.bookmarked : rAtt.bookmarked,
      };
    }
  }

  const mockMap = new Map<string, MockExamResult>();
  for (const r of [...(remote.mockResults || []), ...(local.mockResults || [])]) {
    mockMap.set(r.id, r);
  }
  const mockResults = Array.from(mockMap.values())
    .sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt))
    .slice(0, 30);

  const dailyLogs = { ...(remote.dailyLogs || {}) };
  for (const [day, lLog] of Object.entries(local.dailyLogs || {})) {
    const rLog = dailyLogs[day];
    if (!rLog) {
      dailyLogs[day] = lLog;
    } else {
      dailyLogs[day] = {
        conceptsRead: Array.from(new Set([...(rLog.conceptsRead || []), ...(lLog.conceptsRead || [])])),
        questionsSolved: Array.from(new Set([...(rLog.questionsSolved || []), ...(lLog.questionsSolved || [])])),
        completedCourse: rLog.completedCourse || lLog.completedCourse,
      };
    }
  }

  return {
    syncCode: local.syncCode || remote.syncCode,
    completedConcepts,
    bookmarkedConcepts,
    questionAttempts,
    mockResults,
    dailyLogs,
    updatedAt: new Date().toISOString(),
  };
}

export async function pullAndMergeCloudState(
  localState: UserStudyState,
  cfg: SupabaseRuntimeConfig
): Promise<{ state: UserStudyState; status: string }> {
  if (!localState.syncCode.trim()) {
    return { state: localState, status: '동기화 코드를 먼저 입력해 주세요.' };
  }
  const client = getClient(cfg);
  if (!client) {
    return {
      state: localState,
      status: '로컬 저장 모드 (Supabase URL/Key 미설정)',
    };
  }

  const syncKey = await hashSyncCode(localState.syncCode);
  const nickname = localState.syncCode.split(/[-:#]/)[0] || '학습자';

  const { data, error } = await client
    .from('jeongcheogi_progress')
    .select('state, updated_at')
    .eq('sync_code', syncKey)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  let merged = localState;
  if (data?.state) {
    merged = mergeStudyStates(localState, data.state as UserStudyState);
  }

  const { error: upErr } = await client.from('jeongcheogi_progress').upsert(
    {
      sync_code: syncKey,
      nickname,
      state: merged,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'sync_code' }
  );

  if (upErr) {
    throw new Error(upErr.message);
  }

  saveLocalState(merged);
  return { state: merged, status: '클라우드 동기화 완료' };
}

export async function pushCloudState(
  state: UserStudyState,
  cfg: SupabaseRuntimeConfig
): Promise<boolean> {
  if (!state.syncCode.trim()) return false;
  const client = getClient(cfg);
  if (!client) return false;

  const syncKey = await hashSyncCode(state.syncCode);
  const nickname = state.syncCode.split(/[-:#]/)[0] || '학습자';
  const { error } = await client.from('jeongcheogi_progress').upsert(
    {
      sync_code: syncKey,
      nickname,
      state,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'sync_code' }
  );
  return !error;
}
