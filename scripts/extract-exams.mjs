import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const PDFJS_PATH = 'C:/Users/TyXD/OneDrive/문서/hancomto/han/node_modules/pdfjs-dist/legacy/build/pdf.mjs';
const pdfjsLib = await import(pathToFileURL(PDFJS_PATH).href);

const PDF_DIR = 'C:/Users/TyXD/.gemini/antigravity/brain/c071d72f-9855-4936-b1ef-893a2f78b790/scratch/2026년 3회_정보처리기사필기_시험대비자료';
const OUT_RAW_PATH = 'C:/Users/TyXD/.gemini/antigravity/brain/35947356-61e0-4967-8154-26613b4a54df/scratch/raw-exams.json';

const ROUNDS = [
  {
    id: '2025-3',
    title: '2025년 3회 정보처리기사 필기',
    year: 2025,
    round: 3,
    totalQuestions: 100,
    file: '1. 2025년3회_정보처리기사필기기출문제.pdf',
    ansStartPage: 8,
  },
  {
    id: '2026-1',
    title: '2026년 1회 정보처리기사 필기',
    year: 2026,
    round: 1,
    totalQuestions: 100,
    file: '2. 2026년1회_정보처리기사필기기출문제.pdf',
    ansStartPage: 9,
  },
  {
    id: '2026-2',
    title: '2026년 2회 정보처리기사 필기',
    year: 2026,
    round: 2,
    totalQuestions: 100,
    file: '3. 2026년2회_기사필기기출문제기출문제.pdf',
    ansStartPage: 8,
  },
];

const CIRCLE_TO_NUM = { '①': 1, '②': 2, '③': 3, '④': 4 };

function subjectForNumber(num) {
  if (num <= 20) return 'subj-1-sw-design';
  if (num <= 40) return 'subj-2-sw-dev';
  if (num <= 60) return 'subj-3-db';
  if (num <= 80) return 'subj-4-lang';
  return 'subj-5-is-mgmt';
}

function charWeight(ch) {
  const code = ch.charCodeAt(0);
  if (ch === ' ') return 0.34;
  if ((code >= 0xac00 && code <= 0xd7a3) || (code >= 0x3131 && code <= 0x318e) || (code >= 0x4e00 && code <= 0x9fff)) {
    return 1.0;
  }
  if (code >= 0x2460 && code <= 0x2473) return 1.0; // circled digits
  if (/[.,;:'"!|ilI]/.test(ch)) return 0.32;
  if (/[()\[\]{}\/\-]/.test(ch)) return 0.4;
  if (/[A-Z0-9]/.test(ch)) return 0.62;
  return 0.52;
}

/**
 * Reconstruct a single visual line from pdfjs text items that may overlap horizontally
 * (common in HWP/InDesign Korean PDFs where punctuation/English runs are overlaid inside Korean runs).
 */
function reconstructLineText(rawItems) {
  const items = rawItems
    .filter((it) => it.str && it.str.trim().length > 0)
    .map((it) => ({
      str: it.str,
      x: it.x,
      w: Math.max(it.w, 1),
    }))
    .sort((a, b) => a.x - b.x);

  if (items.length === 0) return '';
  if (items.length === 1) return items[0].str.trim();

  // Separate base items vs overlaid items whose start x falls strictly inside a wider preceding item
  const tokens = [];
  for (const it of items) {
    // Find a previous token that spans across it.x
    const host = tokens.find(
      (t) => t.str.length > 2 && it.x > t.x + 1 && it.x < t.x + t.w - 1
    );
    if (host) {
      host.overlays.push(it);
    } else {
      tokens.push({ ...it, overlays: [] });
    }
  }

  const parts = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    let text = t.str;
    if (t.overlays.length > 0) {
      // Compute approximate x positions of each character boundary in t.str
      const chars = [...t.str];
      const weights = chars.map(charWeight);
      const totalW = weights.reduce((a, b) => a + b, 0) || 1;
      const boundaries = [t.x];
      let acc = 0;
      for (const w of weights) {
        acc += w;
        boundaries.push(t.x + (acc / totalW) * t.w);
      }

      // Determine insertion index for each overlay (descending by index so splices don't shift earlier ones)
      const insertions = t.overlays.map((ov) => {
        let bestIdx = 0;
        let bestDist = Infinity;
        for (let b = 0; b < boundaries.length; b++) {
          const d = Math.abs(boundaries[b] - ov.x);
          if (d < bestDist) {
            bestDist = d;
            bestIdx = b;
          }
        }
        // Prefer snapping to an adjacent space if within 1 character
        if (bestIdx > 0 && chars[bestIdx - 1] === ' ') {
          // insert right before the space for punctuation like , . ) ; :
          if (/^[,.)\]}:;?!]+$/.test(ov.str.trim())) {
            bestIdx = bestIdx - 1;
          }
        } else if (bestIdx < chars.length && chars[bestIdx] === ' ') {
          // fine: right before space
        }
        return { idx: bestIdx, x: ov.x, str: ov.str };
      });

      // Sort by idx desc, then x desc
      insertions.sort((a, b) => (b.idx !== a.idx ? b.idx - a.idx : b.x - a.x));
      for (const ins of insertions) {
        const prevCh = chars[ins.idx - 1] || '';
        const nextCh = chars[ins.idx] || '';
        const s = ins.str.trim();
        const isPunct = /^[,.)\]}:;?!]+$/.test(s);
        let insertStr = s;
        if (!isPunct) {
          if (prevCh && prevCh !== ' ' && !/[(\[{'"‘“]/.test(prevCh) && !/^[,.)\]}:;?!]/.test(s)) {
            // Keep tight if attaching Korean particle or parens, otherwise space if needed
          }
          if (nextCh && nextCh !== ' ' && !/^[(\[{'"‘“]/.test(s) && /[a-zA-Z0-9]$/.test(s) && /[a-zA-Z0-9]/.test(nextCh)) {
            insertStr += ' ';
          }
        }
        chars.splice(ins.idx, 0, insertStr);
      }
      text = chars.join('');
    }

    if (i > 0) {
      const prev = tokens[i - 1];
      const gap = t.x - (prev.x + prev.w);
      const prevStr = parts[parts.length - 1] || '';
      const needSpace =
        gap > 2.2 &&
        !prevStr.endsWith(' ') &&
        !text.startsWith(' ') &&
        !/^[,.)\]}:;?!]$/.test(text.trim());
      if (needSpace) parts.push(' ');
    }
    parts.push(text);
  }

  return parts.join('').replace(/\s{2,}/g, ' ').trim();
}

function mulMatrix(m1, m2) {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

async function extractPageData(doc, pageNum) {
  const page = await doc.getPage(pageNum);
  const vp = page.getViewport({ scale: 1 });
  const midX = vp.width / 2;
  const tc = await page.getTextContent();

  const rawItems = tc.items
    .filter((i) => typeof i.str === 'string' && i.str.trim().length > 0)
    .map((i) => ({
      str: i.str,
      x: i.transform[4],
      y: i.transform[5],
      w: i.width,
      h: Math.abs(i.transform[3]) || 9,
      col: i.transform[4] < midX ? 0 : 1,
    }));

  // Group into lines by (col, y within 3.2pt)
  rawItems.sort((a, b) => {
    if (a.col !== b.col) return a.col - b.col;
    if (Math.abs(b.y - a.y) > 3.2) return b.y - a.y;
    return a.x - b.x;
  });

  const lines = [];
  for (const it of rawItems) {
    const last = lines[lines.length - 1];
    if (last && last.col === it.col && Math.abs(last.y - it.y) <= 3.2) {
      last.items.push(it);
    } else {
      lines.push({ page: pageNum, col: it.col, y: it.y, items: [it] });
    }
  }

  for (const l of lines) {
    l.minX = Math.min(...l.items.map((i) => i.x));
    l.maxX = Math.max(...l.items.map((i) => i.x + i.w));
    l.text = reconstructLineText(l.items);
  }

  // Extract image positions and vector graphics count per region
  const ops = await page.getOperatorList();
  let ctm = [1, 0, 0, 1, 0, 0];
  const stack = [];
  const images = [];
  const vectorOps = [];

  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i];
    const args = ops.argsArray[i];
    if (fn === pdfjsLib.OPS.save) {
      stack.push([...ctm]);
    } else if (fn === pdfjsLib.OPS.restore) {
      ctm = stack.pop() || [1, 0, 0, 1, 0, 0];
    } else if (fn === pdfjsLib.OPS.transform) {
      ctm = mulMatrix(ctm, args);
    } else if (
      fn === pdfjsLib.OPS.paintImageXObject ||
      fn === pdfjsLib.OPS.paintInlineImageXObject ||
      fn === pdfjsLib.OPS.paintImageMaskXObject
    ) {
      images.push({
        x: ctm[4],
        y: ctm[5],
        w: Math.abs(ctm[0]),
        h: Math.abs(ctm[3]),
        col: ctm[4] < midX ? 0 : 1,
      });
    } else if (fn === pdfjsLib.OPS.constructPath) {
      // Track rough bounding box of stroked/filled paths
      const coords = args[1];
      if (Array.isArray(coords) && coords.length >= 2) {
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (let k = 0; k + 1 < coords.length; k += 2) {
          const px = ctm[0] * coords[k] + ctm[2] * coords[k + 1] + ctm[4];
          const py = ctm[1] * coords[k] + ctm[3] * coords[k + 1] + ctm[5];
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
        }
        if (isFinite(minX) && maxY < 780 && minY > 45) {
          vectorOps.push({ minX, maxX, minY, maxY, w: maxX - minX, h: maxY - minY, col: minX < midX ? 0 : 1 });
        }
      }
    }
  }

  return { pageNum, width: vp.width, height: vp.height, lines, images, vectorOps };
}

function isBoilerplateLine(line, pageNum) {
  const t = line.text.trim();
  if (!t) return true;
  if (line.y > 780 || line.y < 42) return true;
  if (/^-\s*\d+\s*-$/.test(t)) return true;
  if (pageNum === 1 && line.y > 555) {
    if (
      t.includes('저작권 안내') ||
      t.includes('시나공 카페') ||
      t.includes('다른 매체에') ||
      t.includes('허락 없이 복제') ||
      t.includes('※ 다음 문제를') ||
      t.includes('답란(①') ||
      t === '.' ||
      t.includes('기출문제 & 정답') ||
      t.includes('정보처리기사 필기')
    ) {
      return true;
    }
  }
  // Subject banners like "제 1 과목 소프트웨어 설계" or "제 과목 소프트웨어 설계1"
  if (/^제\s*\d?\s*과목\s+/.test(t)) return true;
  return false;
}

const CROPPED_IMAGE_IDS = new Set([
  '2025-3-026', '2025-3-029',
  '2026-1-044', '2026-1-099',
  '2026-2-022', '2026-2-024', '2026-2-043', '2026-2-046', '2026-2-067', '2026-2-092',
]);

const MANUAL_VISUAL_OVERRIDES = {
  '2026-1-044': {
    questionText: '다음 R과 S 두 릴레이션에 대한 Division 연산의 수행 결과는?',
    choices: ['D3: A, B', 'D2: 2, 2', 'D3: A', 'D1: a, b'],
  },
  '2026-2-067': {
    questionText: '다음 Python 프로그램이 실행되었을 때, 실행 결과는?',
    codeSnippet: {
      language: 'python',
      code: 'a = ["대", "한", "민", "국"]\nfor i in a:\n    print(i)',
    },
    choices: ['대한민국', '대 / 한 / 민 / 국 (각 줄 출력)', '대', '대대대대'],
  },
};

function splitQuestionAndChoices(qLines, qNum) {
  // Remove leading "N." from the first line
  const cleanedLines = qLines.map((l, idx) => {
    let text = l.text;
    if (idx === 0) {
      text = text.replace(new RegExp(`^${qNum}\\.\\s*`), '');
    }
    return { ...l, text };
  });

  // Join lines with newline so we can locate ① ② ③ ④ cleanly while preserving code/box linebreaks
  const fullText = cleanedLines.map((l) => l.text).join('\n');

  const idx1 = fullText.indexOf('①');
  const idx2 = idx1 >= 0 ? fullText.indexOf('②', idx1 + 1) : -1;
  const idx3 = idx2 >= 0 ? fullText.indexOf('③', idx2 + 1) : -1;
  let idx4 = idx3 >= 0 ? fullText.indexOf('④', idx3 + 1) : -1;
  // Handle original PDF typo where ④ was printed as a second ③ (e.g., 2025-3-091)
  if (idx4 < 0 && idx3 >= 0) {
    idx4 = fullText.indexOf('③', idx3 + 1);
  }

  if (idx1 < 0 || idx2 < 0 || idx3 < 0 || idx4 < 0) {
    return {
      questionText: fullText.trim(),
      choices: null,
      rawFullText: fullText,
    };
  }

  const stemRaw = fullText.slice(0, idx1).trim();
  const c1 = fullText.slice(idx1 + 1, idx2).trim();
  const c2 = fullText.slice(idx2 + 1, idx3).trim();
  const c3 = fullText.slice(idx3 + 1, idx4).trim();
  const c4 = fullText.slice(idx4 + 1).trim();

  const normalizeChoice = (c) =>
    c
      .replace(/\n+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();

  return {
    questionText: stemRaw,
    choices: [normalizeChoice(c1), normalizeChoice(c2), normalizeChoice(c3), normalizeChoice(c4)],
    rawFullText: fullText,
  };
}

async function processRound(roundSpec) {
  const pdfPath = path.join(PDF_DIR, roundSpec.file);
  const doc = await pdfjsLib.getDocument({ url: pdfPath, verbosity: 0 }).promise;
  const pages = [];
  for (let p = 1; p <= doc.numPages; p++) {
    pages.push(await extractPageData(doc, p));
  }

  // 1. Collect all question lines from pages 1 .. ansStartPage - 1
  const qStream = [];
  for (let p = 0; p < roundSpec.ansStartPage - 1; p++) {
    const pg = pages[p];
    for (const col of [0, 1]) {
      const colLines = pg.lines
        .filter((l) => l.col === col && !isBoilerplateLine(l, pg.pageNum))
        .sort((a, b) => b.y - a.y);
      qStream.push(...colLines);
    }
  }

  // Segment into questions 1..100
  const rawQuestions = [];
  let current = null;
  let expectedNum = 1;

  for (const line of qStream) {
    const marginOk = line.col === 0 ? line.minX <= 62 : line.minX <= 322;
    const m = line.text.match(/^(\d{1,3})\.\s*(.*)$/);
    if (m && marginOk && Number(m[1]) === expectedNum) {
      if (current) rawQuestions.push(current);
      current = {
        number: expectedNum,
        lines: [line],
      };
      expectedNum++;
    } else if (current) {
      current.lines.push(line);
    }
  }
  if (current) rawQuestions.push(current);

  // 2. Parse answer table from ansStartPage (y >= 580)
  const ansPage = pages[roundSpec.ansStartPage - 1];
  const ansMap = new Map();
  const ansText = ansPage.lines
    .filter((l) => l.y >= 580)
    .map((l) => l.text)
    .join(' ');
  for (const m of ansText.matchAll(/(\d{1,3})\.\s*([①②③④])/g)) {
    ansMap.set(Number(m[1]), CIRCLE_TO_NUM[m[2]]);
  }

  // 3. Parse explanations using exact badge coordinates across ansStartPage..numPages
  const badges = [];
  for (let p = roundSpec.ansStartPage - 1; p < pages.length; p++) {
    const pg = pages[p];
    const pgBadges = pg.images
      .filter(
        (img) =>
          img.h >= 10 &&
          img.h <= 15 &&
          img.w >= 8 &&
          img.w <= 26 &&
          ((img.x >= 38 && img.x <= 60) || (img.x >= 295 && img.x <= 325))
      )
      .map((img) => ({
        page: pg.pageNum,
        col: img.x < 290 ? 0 : 1,
        y: img.y,
      }))
      .sort((a, b) => (a.col !== b.col ? a.col - b.col : b.y - a.y));
    badges.push(...pgBadges);
  }

  // Assign number 1..100 to badges in reading order
  badges.forEach((b, idx) => {
    b.number = idx + 1;
    b.lines = [];
  });

  // Stream explanation lines in reading order and assign to active badge
  let bIdx = -1;
  for (let p = roundSpec.ansStartPage - 1; p < pages.length; p++) {
    const pg = pages[p];
    const yMax = pg.pageNum === roundSpec.ansStartPage ? 578 : 780;
    for (const col of [0, 1]) {
      const colLines = pg.lines
        .filter((l) => l.col === col && l.y <= yMax && l.y >= 42 && !/^-\s*\d+\s*-$/.test(l.text))
        .sort((a, b) => b.y - a.y);

      for (const line of colLines) {
        // Advance bIdx if the next badge is on this (page, col) and at or above (line.y - 4)
        while (
          bIdx + 1 < badges.length &&
          (badges[bIdx + 1].page < pg.pageNum ||
            (badges[bIdx + 1].page === pg.pageNum && badges[bIdx + 1].col < col) ||
            (badges[bIdx + 1].page === pg.pageNum &&
              badges[bIdx + 1].col === col &&
              badges[bIdx + 1].y >= line.y - 5))
        ) {
          bIdx++;
        }
        if (bIdx >= 0 && bIdx < badges.length) {
          badges[bIdx].lines.push(line.text);
        }
      }
    }
  }

  const explMap = new Map();
  for (const b of badges) {
    explMap.set(b.number, b.lines.join('\n').trim());
  }

  // 4. Assemble question objects + bounding boxes + visual/diagram detection
  const questions = rawQuestions.map((rq) => {
    const id = `${roundSpec.id}-${String(rq.number).padStart(3, '0')}`;
    const parsed = splitQuestionAndChoices(rq.lines, rq.number);

    // Compute per-(page, col) bounding boxes
    const segments = [];
    for (const l of rq.lines) {
      let seg = segments.find((s) => s.page === l.page && s.col === l.col);
      if (!seg) {
        seg = { page: l.page, col: l.col, yTop: l.y, yBottom: l.y };
        segments.push(seg);
      } else {
        if (l.y > seg.yTop) seg.yTop = l.y;
        if (l.y < seg.yBottom) seg.yBottom = l.y;
      }
    }

    // Check embedded images (excluding watermark/logo) and vector graphics inside question segments
    let embeddedImgs = 0;
    let vectorCount = 0;
    for (const seg of segments) {
      const pg = pages[seg.page - 1];
      for (const img of pg.images) {
        if (img.w > 140 && img.h > 140) continue; // watermark
        if (img.y > 740) continue; // header logo
        if (img.col === seg.col && img.y >= seg.yBottom - 20 && img.y <= seg.yTop + 15) {
          embeddedImgs++;
        }
      }
      for (const v of pg.vectorOps) {
        if (v.col === seg.col && v.maxY >= seg.yBottom - 10 && v.minY <= seg.yTop + 15) {
          vectorCount++;
        }
      }
    }

    const visualKeywords = /(그림|트리|순서도|다이어그램|릴레이션|테이블|표\s|회로|그래프|차트|간트|상태\s*전이|흐름도|스케줄링|패킷|서브넷|B-트리|이진\s*트리|UML|DFD|ERD|SQL)/i;
    const hasVisualKeyword = visualKeywords.test(parsed.questionText);

    const override = MANUAL_VISUAL_OVERRIDES[id];
    const qObj = {
      id,
      roundId: roundSpec.id,
      number: rq.number,
      subjectId: subjectForNumber(rq.number),
      questionText: override?.questionText ?? parsed.questionText,
      ...(override?.codeSnippet ? { codeSnippet: override.codeSnippet } : {}),
      ...(CROPPED_IMAGE_IDS.has(id) ? { imageUrl: `/images/exams/${id}.png` } : {}),
      choices: override?.choices ?? parsed.choices,
      answer: ansMap.get(rq.number) ?? null,
      originalExplanation: explMap.get(rq.number) ?? '',
      _meta: {
        segments,
        embeddedImgs,
        vectorCount,
        hasVisualKeyword,
      },
    };
    return qObj;
  });

  return {
    round: {
      id: roundSpec.id,
      title: roundSpec.title,
      year: roundSpec.year,
      round: roundSpec.round,
      totalQuestions: roundSpec.totalQuestions,
    },
    questions,
    stats: {
      extractedQuestions: questions.length,
      validChoices: questions.filter((q) => Array.isArray(q.choices) && q.choices.every((c) => c && c.trim())).length,
      validAnswers: questions.filter((q) => [1, 2, 3, 4].includes(q.answer)).length,
      validExplanations: questions.filter((q) => q.originalExplanation && q.originalExplanation.trim().length > 0).length,
      badgeCount: badges.length,
      embeddedImgQuestions: questions.filter((q) => q._meta.embeddedImgs > 0).map((q) => q.id),
      highVectorQuestions: questions.filter((q) => q._meta.vectorCount >= 6).map((q) => `${q.id}(v=${q._meta.vectorCount})`),
    },
  };
}

async function main() {
  const rounds = [];
  const questions = [];

  for (const spec of ROUNDS) {
    const res = await processRound(spec);
    rounds.push(res.round);
    questions.push(...res.questions);
    console.log(`\n=== ${spec.id} ===`);
    console.log('Stats:', JSON.stringify(res.stats, null, 2));
    const missingChoices = res.questions.filter((q) => !q.choices || q.choices.some((c) => !c));
    if (missingChoices.length) {
      console.log('Missing choices:', missingChoices.map((q) => q.id));
    }
  }

  await fs.mkdir(path.dirname(OUT_RAW_PATH), { recursive: true });
  await fs.writeFile(OUT_RAW_PATH, JSON.stringify({ rounds, questions }, null, 2), 'utf8');
  console.log(`\nSaved raw extraction (${questions.length} questions) to ${OUT_RAW_PATH}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
