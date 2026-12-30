import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

const VALID_SUBJECTS = new Set([
  'subj-1-sw-design',
  'subj-2-sw-dev',
  'subj-3-db',
  'subj-4-lang',
  'subj-5-is-mgmt',
]);

const EXPECTED_ROUNDS = ['2025-3', '2026-1', '2026-2'];

function expectedConceptSubject(num) {
  if (num >= 1 && num <= 72) return 'subj-1-sw-design';
  if (num >= 73 && num <= 162) return 'subj-2-sw-dev';
  if (num >= 163 && num <= 231) return 'subj-3-db';
  if (num >= 232 && num <= 314) return 'subj-4-lang';
  if (num >= 315 && num <= 376) return 'subj-5-is-mgmt';
  return null;
}

function expectedExamSubject(num) {
  if (num >= 1 && num <= 20) return 'subj-1-sw-design';
  if (num >= 21 && num <= 40) return 'subj-2-sw-dev';
  if (num >= 41 && num <= 60) return 'subj-3-db';
  if (num >= 61 && num <= 80) return 'subj-4-lang';
  if (num >= 81 && num <= 100) return 'subj-5-is-mgmt';
  return null;
}

function hasRawMarkdown(str, isCodeField = false) {
  if (typeof str !== 'string') return false;
  if (isCodeField) {
    return /```/.test(str);
  }
  return /\*\*|###|```/.test(str);
}

function checkNoMarkdownInObject(obj, pathLabel, errors, isCodeField = false) {
  if (typeof obj === 'string') {
    if (hasRawMarkdown(obj, isCodeField)) {
      const snippet = obj.replace(/\s+/g, ' ').slice(0, 80);
      errors.push(`${pathLabel} contains raw markdown (**, ###, or \`\`\`): "${snippet}"`);
    }
    return;
  }
  if (Array.isArray(obj)) {
    obj.forEach((item, idx) =>
      checkNoMarkdownInObject(item, `${pathLabel}[${idx}]`, errors, isCodeField)
    );
    return;
  }
  if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      const childIsCode = isCodeField || k === 'code';
      checkNoMarkdownInObject(v, `${pathLabel}.${k}`, errors, childIsCode);
    }
  }
}

async function fileExistsInPublic(urlPath) {
  if (typeof urlPath !== 'string' || !urlPath.trim()) return false;
  const rel = urlPath.replace(/^\/+/, '');
  const fullPath = path.join(PUBLIC_DIR, rel);
  try {
    const stat = await fs.stat(fullPath);
    return stat.isFile() && stat.size > 0;
  } catch {
    return false;
  }
}

async function verifyConcepts(errors) {
  const conceptsPath = path.join(PUBLIC_DIR, 'data', 'concepts.json');
  let raw;
  try {
    raw = await fs.readFile(conceptsPath, 'utf8');
  } catch (err) {
    errors.push(`[concepts.json] Cannot read file at ${conceptsPath}: ${err.message}`);
    return new Map();
  }

  let concepts;
  try {
    concepts = JSON.parse(raw);
  } catch (err) {
    errors.push(`[concepts.json] Invalid JSON: ${err.message}`);
    return new Map();
  }

  if (!Array.isArray(concepts)) {
    errors.push(`[concepts.json] Root must be an array`);
    return new Map();
  }

  if (concepts.length !== 376) {
    errors.push(`[concepts.json] Expected exactly 376 items, got ${concepts.length}`);
  }

  const conceptMap = new Map();
  const seenNumbers = new Set();
  let supplementCount = 0;
  let imageCount = 0;

  for (let i = 0; i < concepts.length; i++) {
    const c = concepts[i];
    const label = `[Concept ${c?.id || `index:${i}`}]`;

    if (!c || typeof c !== 'object') {
      errors.push(`${label} Item is not an object`);
      continue;
    }

    if (typeof c.id !== 'string' || !/^core-\d{3}$/.test(c.id)) {
      errors.push(`${label} Invalid id format (expected core-001..core-376): ${c.id}`);
    } else if (conceptMap.has(c.id)) {
      errors.push(`${label} Duplicate id: ${c.id}`);
    } else {
      conceptMap.set(c.id, c);
    }

    if (typeof c.number !== 'number' || !Number.isInteger(c.number) || c.number < 1 || c.number > 376) {
      errors.push(`${label} Invalid number (expected integer 1..376): ${c.number}`);
    } else {
      if (seenNumbers.has(c.number)) {
        errors.push(`${label} Duplicate number: ${c.number}`);
      }
      seenNumbers.add(c.number);

      const expectedId = `core-${String(c.number).padStart(3, '0')}`;
      if (c.id !== expectedId) {
        errors.push(`${label} id "${c.id}" does not match number ${c.number} (expected "${expectedId}")`);
      }

      const expSubj = expectedConceptSubject(c.number);
      if (expSubj && c.subjectId !== expSubj) {
        errors.push(`${label} subjectId "${c.subjectId}" does not match expected "${expSubj}" for number ${c.number}`);
      }
    }

    if (!VALID_SUBJECTS.has(c.subjectId)) {
      errors.push(`${label} Invalid subjectId: ${c.subjectId}`);
    }

    if (
      typeof c.importanceStars !== 'number' ||
      !Number.isInteger(c.importanceStars) ||
      c.importanceStars < 1 ||
      c.importanceStars > 5
    ) {
      errors.push(`${label} Invalid importanceStars (expected integer 1..5): ${c.importanceStars}`);
    }

    if (typeof c.title !== 'string' || !c.title.trim()) {
      errors.push(`${label} Missing or empty title`);
    }

    if (!Array.isArray(c.examAppearances)) {
      errors.push(`${label} examAppearances must be an array`);
    }

    if (c.supplement) {
      supplementCount++;
      if (typeof c.supplement.explanation !== 'string' || !c.supplement.explanation.trim()) {
        errors.push(`${label} supplement.explanation must be a non-empty string`);
      }
    }

    if (c.imageUrls !== undefined) {
      if (!Array.isArray(c.imageUrls)) {
        errors.push(`${label} imageUrls must be an array if present`);
      } else {
        for (const url of c.imageUrls) {
          imageCount++;
          const ok = await fileExistsInPublic(url);
          if (!ok) {
            errors.push(`${label} Missing or empty image file for imageUrls entry: "${url}"`);
          }
        }
      }
    }

    checkNoMarkdownInObject(c, label, errors);
  }

  for (let n = 1; n <= 376; n++) {
    const id = `core-${String(n).padStart(3, '0')}`;
    if (!conceptMap.has(id)) {
      errors.push(`[concepts.json] Missing required concept id: ${id}`);
    }
  }

  return { conceptMap, totalConcepts: concepts.length, supplementCount, imageCount };
}

async function verifyExams(conceptMap, errors) {
  const examsPath = path.join(PUBLIC_DIR, 'data', 'exams.json');
  let raw;
  try {
    raw = await fs.readFile(examsPath, 'utf8');
  } catch (err) {
    errors.push(`[exams.json] Cannot read file at ${examsPath}: ${err.message}`);
    return { totalRounds: 0, totalQuestions: 0, examImageCount: 0 };
  }

  let data;
  try {
    data = JSON.parse(raw);
  } catch (err) {
    errors.push(`[exams.json] Invalid JSON: ${err.message}`);
    return { totalRounds: 0, totalQuestions: 0, examImageCount: 0 };
  }

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    errors.push(`[exams.json] Root must be an object { rounds, questions }`);
    return { totalRounds: 0, totalQuestions: 0, examImageCount: 0 };
  }

  const { rounds, questions } = data;

  if (!Array.isArray(rounds)) {
    errors.push(`[exams.json] "rounds" must be an array`);
  } else {
    if (rounds.length !== EXPECTED_ROUNDS.length) {
      errors.push(`[exams.json] Expected ${EXPECTED_ROUNDS.length} rounds, got ${rounds.length}`);
    }
    const roundIds = new Set(rounds.map((r) => r?.id));
    for (const exp of EXPECTED_ROUNDS) {
      if (!roundIds.has(exp)) {
        errors.push(`[exams.json] Missing expected round: "${exp}"`);
      }
    }
  }

  if (!Array.isArray(questions)) {
    errors.push(`[exams.json] "questions" must be an array`);
    return { totalRounds: Array.isArray(rounds) ? rounds.length : 0, totalQuestions: 0, examImageCount: 0 };
  }

  if (questions.length !== 300) {
    errors.push(`[exams.json] Expected exactly 300 questions, got ${questions.length}`);
  }

  const seenIds = new Set();
  const numbersByRound = new Map(EXPECTED_ROUNDS.map((r) => [r, new Set()]));
  let examImageCount = 0;

  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    const label = `[Question ${q?.id || `index:${i}`}]`;

    if (!q || typeof q !== 'object') {
      errors.push(`${label} Item is not an object`);
      continue;
    }

    if (typeof q.id !== 'string' || !q.id.trim()) {
      errors.push(`${label} Missing or invalid id`);
    } else if (seenIds.has(q.id)) {
      errors.push(`${label} Duplicate question id: ${q.id}`);
    } else {
      seenIds.add(q.id);
    }

    if (!EXPECTED_ROUNDS.includes(q.roundId)) {
      errors.push(`${label} Invalid roundId: "${q.roundId}"`);
    } else if (typeof q.number === 'number' && Number.isInteger(q.number) && q.number >= 1 && q.number <= 100) {
      const roundSet = numbersByRound.get(q.roundId);
      if (roundSet.has(q.number)) {
        errors.push(`${label} Duplicate question number ${q.number} in round ${q.roundId}`);
      }
      roundSet.add(q.number);
    }

    if (typeof q.number !== 'number' || !Number.isInteger(q.number) || q.number < 1 || q.number > 100) {
      errors.push(`${label} Invalid question number (expected 1..100): ${q.number}`);
    } else {
      const expSubj = expectedExamSubject(q.number);
      if (expSubj && q.subjectId !== expSubj) {
        errors.push(`${label} subjectId "${q.subjectId}" does not match expected "${expSubj}" for Q${q.number}`);
      }
    }

    if (!VALID_SUBJECTS.has(q.subjectId)) {
      errors.push(`${label} Invalid subjectId: "${q.subjectId}"`);
    }

    if (typeof q.questionText !== 'string' || !q.questionText.trim()) {
      errors.push(`${label} Missing or empty questionText`);
    }

    if (
      !Array.isArray(q.choices) ||
      q.choices.length !== 4 ||
      q.choices.some((ch) => typeof ch !== 'string' || !ch.trim())
    ) {
      errors.push(`${label} Must have exactly 4 non-empty choices`);
    }

    if (![1, 2, 3, 4].includes(q.answer)) {
      errors.push(`${label} Invalid answer (expected 1..4): ${q.answer}`);
    }

    if (typeof q.clue !== 'string' || !q.clue.trim()) {
      errors.push(`${label} Missing or empty clue`);
    }

    if (typeof q.originalExplanation !== 'string' || !q.originalExplanation.trim()) {
      errors.push(`${label} Missing or empty originalExplanation`);
    }

    if (
      !Array.isArray(q.choiceAnalyses) ||
      q.choiceAnalyses.length !== 4 ||
      q.choiceAnalyses.some((ca) => typeof ca !== 'string' || !ca.trim())
    ) {
      errors.push(`${label} choiceAnalyses must be an array of 4 non-empty strings`);
    } else if ([1, 2, 3, 4].includes(q.answer)) {
      const ansIdx = q.answer - 1;
      if (!q.choiceAnalyses[ansIdx].includes('[정답]')) {
        errors.push(
          `${label} answer=${q.answer}, but choiceAnalyses[${ansIdx}] does not contain "[정답]"`
        );
      }
      q.choiceAnalyses.forEach((ca, idx) => {
        if (idx !== ansIdx && ca.includes('[정답]')) {
          errors.push(
            `${label} Distractor choiceAnalyses[${idx}] wrongly contains "[정답]" (answer=${q.answer})`
          );
        }
      });
    }

    if (!Array.isArray(q.linkedConceptIds) || q.linkedConceptIds.length === 0) {
      errors.push(`${label} linkedConceptIds must be a non-empty array`);
    } else {
      for (const cid of q.linkedConceptIds) {
        if (!conceptMap.has(cid)) {
          errors.push(`${label} linkedConceptId "${cid}" does not exist in concepts.json`);
        }
      }
    }

    if (q.imageUrl !== undefined && q.imageUrl !== null && q.imageUrl !== '') {
      examImageCount++;
      const ok = await fileExistsInPublic(q.imageUrl);
      if (!ok) {
        errors.push(`${label} Missing or empty image file for imageUrl: "${q.imageUrl}"`);
      }
    }

    checkNoMarkdownInObject(q, label, errors);
  }

  for (const roundId of EXPECTED_ROUNDS) {
    const nums = numbersByRound.get(roundId);
    if (nums.size !== 100) {
      const missing = [];
      for (let n = 1; n <= 100; n++) {
        if (!nums.has(n)) missing.push(n);
      }
      errors.push(
        `[exams.json] Round "${roundId}" has ${nums.size}/100 questions. Missing numbers: ${missing.slice(0, 20).join(', ')}${missing.length > 20 ? '...' : ''}`
      );
    }
  }

  return {
    totalRounds: Array.isArray(rounds) ? rounds.length : 0,
    totalQuestions: questions.length,
    examImageCount,
  };
}

async function main() {
  const errors = [];

  const conceptStats = await verifyConcepts(errors);
  const conceptMap = conceptStats.conceptMap || new Map();
  const examStats = await verifyExams(conceptMap, errors);

  console.log(
    `Verified concepts: ${conceptStats.totalConcepts ?? 0}/376 (supplements: ${conceptStats.supplementCount ?? 0}, images: ${conceptStats.imageCount ?? 0})`
  );
  console.log(
    `Verified exams: ${examStats.totalRounds}/3 rounds, ${examStats.totalQuestions}/300 questions (cropped images: ${examStats.examImageCount})`
  );

  if (errors.length > 0) {
    console.error(`\nVerification FAILED with ${errors.length} error(s):`);
    const maxPrint = 100;
    for (const e of errors.slice(0, maxPrint)) {
      console.error(' -', e);
    }
    if (errors.length > maxPrint) {
      console.error(` ... and ${errors.length - maxPrint} more error(s).`);
    }
    process.exit(1);
  }

  console.log('\nALL DATA & CLEAN FORMATTING CHECKS PASSED (0 errors)!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
