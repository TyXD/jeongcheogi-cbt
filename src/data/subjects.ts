import type { SubjectId, SubjectMeta } from '../types/study';

export const SUBJECTS: SubjectMeta[] = [
  {
    id: 'subj-1-sw-design',
    order: 1,
    shortLabel: '1과목',
    title: '소프트웨어 설계',
    questionRange: '1~20번',
    accentColor: '#2563eb',
  },
  {
    id: 'subj-2-sw-dev',
    order: 2,
    shortLabel: '2과목',
    title: '소프트웨어 개발',
    questionRange: '21~40번',
    accentColor: '#7c3aed',
  },
  {
    id: 'subj-3-db',
    order: 3,
    shortLabel: '3과목',
    title: '데이터베이스 구축',
    questionRange: '41~60번',
    accentColor: '#059669',
  },
  {
    id: 'subj-4-lang',
    order: 4,
    shortLabel: '4과목',
    title: '프로그래밍 언어 활용',
    questionRange: '61~80번',
    accentColor: '#d97706',
  },
  {
    id: 'subj-5-is-mgmt',
    order: 5,
    shortLabel: '5과목',
    title: '정보시스템 구축 관리',
    questionRange: '81~100번',
    accentColor: '#dc2626',
  },
];

export const SUBJECT_MAP: Record<SubjectId, SubjectMeta> = SUBJECTS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<SubjectId, SubjectMeta>
);

export function getSubjectMeta(id: SubjectId): SubjectMeta {
  return SUBJECT_MAP[id] || SUBJECTS[0];
}
