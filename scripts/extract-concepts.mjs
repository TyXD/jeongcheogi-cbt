import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const PDF_PATH =
  'C:\\Users\\TyXD\\.gemini\\antigravity\\brain\\c071d72f-9855-4936-b1ef-893a2f78b790\\.user_uploaded\\media_1798447916396_a4dca0c4.pdf';
const PDFJS_MODULE =
  'file:///C:/Users/TyXD/OneDrive/문서/hancomto/han/node_modules/pdfjs-dist/legacy/build/pdf.mjs';
const OUT_DIR = path.resolve('c:\\Users\\TyXD\\OneDrive\\문서\\hancomto\\jeongcheogi\\public\\data');
const OUT_PATH = path.join(OUT_DIR, 'concepts.json');
const SUPPLEMENTS_DIR = path.resolve(
  'c:\\Users\\TyXD\\OneDrive\\문서\\hancomto\\jeongcheogi\\scripts\\supplements'
);

const SUBJECT_RANGES = [
  { min: 1, max: 72, id: 'subj-1-sw-design' },
  { min: 73, max: 162, id: 'subj-2-sw-dev' },
  { min: 163, max: 231, id: 'subj-3-db' },
  { min: 232, max: 314, id: 'subj-4-lang' },
  { min: 315, max: 376, id: 'subj-5-is-mgmt' },
];

// Known subject banner locations (page, colIndex 0=left 1=right)
const SUBJECT_BANNERS = new Set(['4:0', '25:0', '47:1', '69:1', '99:0']);

const COL_SPLIT_X = 338;
const LEFT_COL_ORIGIN = 71;
const RIGHT_COL_ORIGIN = 349;

function getSubjectId(num) {
  for (const r of SUBJECT_RANGES) {
    if (num >= r.min && num <= r.max) return r.id;
  }
  return 'subj-5-is-mgmt';
}

function getImportanceStars(count) {
  if (count === 0) return 1;
  if (count <= 2) return 2;
  if (count <= 4) return 3;
  if (count <= 7) return 4;
  return 5;
}

function cleanPuaAndMarkdown(str) {
  if (!str) return '';
  return str
    .replace(/\uE355/g, '[예]')
    .replace(/\uE24B/g, '⑪')
    .replace(/[\uE000-\uF8FF]/g, '')
    .replace(/\*\*/g, '')
    .replace(/__/g, '')
    .replace(/###+/g, '')
    .replace(/```/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function joinWrappedText(prev, next) {
  if (!prev) return next;
  if (!next) return prev;
  const p = prev.trimEnd();
  const n = next.trimStart();
  if (!p) return n;
  if (!n) return p;
  // If prev ends with hyphen, keep directly
  if (p.endsWith('-')) return p + n;
  // If prev ends with sentence punctuation or comma/colon/paren, add space
  if (/[.,;:!?)\]]$/.test(p)) return p + ' ' + n;
  // If both sides are ASCII letters/digits, add space
  if (/[A-Za-z0-9]$/.test(p) && /^[A-Za-z0-9(]/.test(n)) return p + ' ' + n;
  // If Korean wraps mid-word, check if next starts with a common particle/ending or if prev ends with Hangul
  // In Korean InDesign justified lines, wrapped lines usually split without space unless a space occurred at line break.
  // Heuristic: if prev length is short (<24 chars), it was probably a deliberate break; otherwise join directly for Hangul-Hangul
  if (/[가-힣]$/.test(p) && /^[가-힣]/.test(n)) {
    // Common standalone Korean words that shouldn't glue if previous ended a phrase
    if (/^(및|또는|등|즉|단|또|그|이|저|각|모든|여러|다음|아래|위|먼저|이후|그러나|하지만|따라서|때문에)$/.test(n.split(' ')[0])) {
      return p + ' ' + n;
    }
    return p + n;
  }
  return p + ' ' + n;
}

function groupIntoLines(items, yTol = 4) {
  if (!items.length) return [];
  const sorted = [...items].sort((a, b) => b.y - a.y || a.x - b.x);
  const lines = [];
  for (const it of sorted) {
    let placed = false;
    for (let i = lines.length - 1; i >= Math.max(0, lines.length - 4); i--) {
      if (Math.abs(lines[i].y - it.y) <= yTol) {
        lines[i].items.push(it);
        placed = true;
        break;
      }
    }
    if (!placed) {
      lines.push({ y: it.y, items: [it] });
    }
  }
  for (const ln of lines) {
    ln.items.sort((a, b) => a.x - b.x);
    ln.xMin = ln.items[0].x;
    ln.xMax = ln.items[ln.items.length - 1].x + ln.items[ln.items.length - 1].w;
    ln.hMax = Math.max(...ln.items.map((i) => i.h));
    // Assemble line text preserving gaps
    let text = '';
    let prevEnd = null;
    for (const it of ln.items) {
      if (prevEnd !== null) {
        const gap = it.x - prevEnd;
        if (gap > 2.2 && !text.endsWith(' ') && !it.s.startsWith(' ')) {
          text += ' ';
        }
      }
      text += it.s;
      prevEnd = it.x + it.w;
    }
    ln.text = cleanPuaAndMarkdown(text);
  }
  return lines.filter((l) => l.text.length > 0);
}

function detectCodeLanguage(linesText, subjectId) {
  const joined = linesText.join('\n');
  if (/#include|printf\s*\(|scanf\s*\(|int\s+main\s*\(/.test(joined)) return 'c';
  if (/System\.out\.|public\s+class|public\s+static\s+void|import\s+java\./.test(joined)) return 'java';
  if (/\bdef\s+\w+\s*\(|\bprint\s*\(|\belif\b|range\s*\(/.test(joined)) return 'python';
  if (/\b(SELECT|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|CREATE\s+TABLE|ALTER\s+TABLE|DROP\s+TABLE|GRANT|REVOKE)\b/i.test(joined)) {
    return 'sql';
  }
  if (subjectId === 'subj-3-db') return 'sql';
  return 'c';
}

function isCodeLine(text) {
  if (!text) return false;
  if (/^#include\b/.test(text)) return true;
  if (/^(int|char|float|double|void|long|short|struct|typedef|return|break|continue|switch|case|default|for|while|do|if|else|public|private|protected|class|static|def|import|from|elif|print)\b/.test(text)) {
    if (/[;{}()=<>]/.test(text)) return true;
  }
  if (/^(System\.out\.|printf\s*\(|scanf\s*\(|SELECT\b|FROM\b|WHERE\b|CREATE\s+TABLE|ALTER\s+TABLE|INSERT\s+INTO|UPDATE\b|DELETE\s+FROM|GROUP\s+BY|ORDER\s+BY)/i.test(text)) {
    return true;
  }
  if (/^[{}();]+$/.test(text)) return true;
  return false;
}

function extractKeywords(title, summary, bullets, tables) {
  const kw = new Set();
  const addKw = (s) => {
    const c = cleanPuaAndMarkdown(s)
      .replace(/^[•\-▶▸*]+/, '')
      .replace(/[()[\]{}.,;:!?]/g, '')
      .trim();
    if (c.length >= 2 && c.length <= 28) kw.add(c);
  };

  // 1. Clean title and parenthetical English/acronyms
  const parenMatches = [...title.matchAll(/\(([^)]+)\)/g)];
  const baseTitle = title.replace(/\([^)]*\)/g, '').trim();
  if (baseTitle.length >= 2 && baseTitle.length <= 24) addKw(baseTitle);
  for (const m of parenMatches) {
    for (const part of m[1].split(/[;,/]/)) {
      const p = part.trim();
      if (p.length >= 2 && p.length <= 24) addKw(p);
    }
  }

  // 2. Acronyms and English/Korean technical terms in text
  const fullText = [summary, ...bullets, ...(tables || []).flatMap((t) => t.rows.flat())].join(' ');
  const termRegex = /([가-힣A-Za-z0-9\-/]+)\(([A-Za-z][A-Za-z0-9\s\-/.]{1,26})\)/g;
  let m;
  while ((m = termRegex.exec(fullText)) !== null && kw.size < 8) {
    if (m[1].length >= 2 && m[1].length <= 16) addKw(m[1]);
    const abbr = m[2].split(/[;,]/)[0].trim();
    if (abbr.length >= 2 && abbr.length <= 20) addKw(abbr);
  }

  // 3. Colon-prefixed bullet labels (e.g., "오용 탐지 : ...")
  for (const b of bullets) {
    const cm = b.match(/^([^:：]{2,20})\s*[:：]/);
    if (cm && kw.size < 8) addKw(cm[1]);
  }

  // 4. First column of tables
  for (const t of tables || []) {
    for (const r of t.rows.slice(0, 4)) {
      if (r[0] && r[0].length >= 2 && r[0].length <= 22 && kw.size < 8) {
        addKw(r[0].replace(/\([^)]*\)/g, '').trim());
      }
    }
  }

  // 5. Fallback: uppercase acronyms (2..10 chars)
  const acroRegex = /\b[A-Z][A-Z0-9\-/]{1,10}\b/g;
  while ((m = acroRegex.exec(fullText)) !== null && kw.size < 6) {
    addKw(m[0]);
  }

  // 6. Fallback: extract meaningful Korean technical noun phrases from summary/bullets if < 3
  const STOPWORDS = new Set([
    '소프트웨어', '시스템', '프로그램', '데이터', '컴퓨터', '개발', '사용', '방법', '기능',
    '과정', '단계', '결과', '경우', '내용', '항목', '구분', '특징', '개념', '개요', '정의',
    '유형', '종류', '원칙', '목적', '요소', '구조', '형태', '방식', '기법', '모형', '관리',
    '설계', '분석', '구현', '테스트', '검증', '유지보수', '작업', '수행', '제공', '표현',
    '정의하고', '통하여', '위해', '대한', '위한', '있는', '하는', '되는', '된다', '한다',
    '있다', '없다', '것으로', '것이다', '등이', '등을', '등의', '또는', '그리고', '하지만',
    '가장', '모든', '여러', '다양한', '특정', '일반', '기본', '주요', '핵심', '관련',
  ]);
  if (kw.size < 4) {
    const tokens = fullText.match(/[가-힣A-Za-z0-9]{2,12}/g) || [];
    const freq = new Map();
    for (const rawTok of tokens) {
      const tok = rawTok.replace(/(은|는|이|가|을|를|의|에|에서|으로|로|와|과|도|만|까지|부터|이다|한다|된다|하며|하고|하여|하는|되는|있는|없는)$/, '');
      if (tok.length >= 2 && tok.length <= 12 && !STOPWORDS.has(tok) && !/^\d+$/.test(tok)) {
        freq.set(tok, (freq.get(tok) || 0) + 1);
      }
    }
    const sorted = [...freq.entries()].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length);
    for (const [tok] of sorted) {
      if (kw.size >= 5) break;
      addKw(tok);
    }
  }

  // Return 3..6 keywords
  const arr = [...kw].filter((k) => !/^\d+$/.test(k) && k !== '예' && k !== '참고');
  return arr.slice(0, 6);
}

function parseConceptBody(rawItems, subjectId) {
  // rawItems is an array of column chunks: [{ items: [...] }, ...]
  // Each chunk's items have xRel (relative to column origin), y, w, h, s
  const allLines = [];
  for (const chunk of rawItems) {
    const lines = groupIntoLines(chunk.items, 3.5);
    for (const ln of lines) {
      allLines.push(ln);
    }
  }

  const tables = [];
  const codeExamples = [];
  const paragraphs = [];
  const bullets = [];

  let i = 0;
  while (i < allLines.length) {
    const ln = allLines[i];

    // Check if this starts a multi-column table block:
    // 1. A line has >= 2 items separated by a clear horizontal gap (>= 14pt) and smaller font (h <= 10.5)
    // 2. OR a line starts deeply indented (xMin >= 55) with table font (h <= 10.5), which happens when
    //    the left-column label is vertically centered on the 2nd line of a multi-line right cell!
    const isTableLikeLine = (line) => {
      if (!line || line.hMax > 10.8) return false;
      if (line.xMin >= 50 && !/^[•\-▶▸]/.test(line.text)) return true;
      for (let k = 1; k < line.items.length; k++) {
        const prev = line.items[k - 1];
        const cur = line.items[k];
        if (cur.x - (prev.x + prev.w) >= 8 && prev.s !== '•' && prev.s !== '-') {
          return true;
        }
      }
      return false;
    };

    if (isTableLikeLine(ln)) {
      // Collect contiguous table region
      const tblLines = [];
      let j = i;
      while (j < allLines.length) {
        const cur = allLines[j];
        const hasBigGap = isTableLikeLine(cur);
        const isSmallIndented = cur.hMax <= 10.5 && cur.xMin >= 4 && (cur.xMin >= 50 || tblLines.length > 0);
        if (hasBigGap || (tblLines.length > 0 && isSmallIndented && !/^예제\s*\d*/.test(cur.text) && !/^형식\s*\d*/.test(cur.text))) {
          // Stop if font jumps back to normal body 11pt full width starting at xMin <= 2
          if (cur.hMax >= 11 && cur.xMin <= 3) break;
          tblLines.push(cur);
          j++;
        } else {
          break;
        }
      }

      if (tblLines.length >= 2) {
        // Determine column split x-positions using left-edge histogram of table items
        const colStarts = [];
        for (const tl of tblLines) {
          // Split line items into cell segments wherever gap >= 12pt
          let segStart = tl.items[0].x;
          colStarts.push(segStart);
          for (let k = 1; k < tl.items.length; k++) {
            const prev = tl.items[k - 1];
            const cur = tl.items[k];
            if (cur.x - (prev.x + prev.w) >= 12 && prev.s !== '•' && prev.s !== '-') {
              colStarts.push(cur.x);
            }
          }
        }
        // Cluster colStarts within 18pt
        colStarts.sort((a, b) => a - b);
        const clusters = [];
        for (const x of colStarts) {
          if (!clusters.length || x - clusters[clusters.length - 1].max > 22) {
            clusters.push({ min: x, max: x, count: 1, sum: x });
          } else {
            const c = clusters[clusters.length - 1];
            c.max = x;
            c.count++;
            c.sum += x;
          }
        }
        // Keep clusters with >= 2 hits
        const majorCols = clusters.filter((c) => c.count >= 2).map((c) => c.min);
        if (majorCols.length >= 2 && majorCols.length <= 5) {
          // Build raw rows
          const rawRows = [];
          for (const tl of tblLines) {
            const row = new Array(majorCols.length).fill('');
            for (const it of tl.items) {
              let colIdx = 0;
              for (let c = 1; c < majorCols.length; c++) {
                if (it.x >= majorCols[c] - 8) colIdx = c;
              }
              row[colIdx] = row[colIdx] ? `${row[colIdx]} ${it.s}` : it.s;
            }
            rawRows.push({ y: tl.y, cells: row.map((c) => cleanPuaAndMarkdown(c)) });
          }

          // Merge wrapped sub-lines into table rows
          const mergedRows = [];
          for (let r = 0; r < rawRows.length; r++) {
            const cur = rawRows[r];
            const nonEmptyCols = cur.cells.map((c, idx) => (c ? idx : -1)).filter((x) => x >= 0);
            if (!mergedRows.length) {
              mergedRows.push(cur.cells);
            } else {
              const prev = mergedRows[mergedRows.length - 1];
              const dy = Math.abs(rawRows[r - 1].y - cur.y);
              // Continuation line if col 0 is empty OR dy is very tight (<= 13) and col 0 looks like continuation (e.g. starts with '(' or lowercase or short wrap)
              const col0IsContinuation =
                !cur.cells[0] ||
                (dy <= 13 &&
                  /^\(/.test(cur.cells[0]) &&
                  prev[0] &&
                  !prev[0].endsWith(')'));
              const allNonEmptyAreRight = nonEmptyCols.length > 0 && nonEmptyCols[0] > 0;
              if ((allNonEmptyAreRight || col0IsContinuation) && dy <= 15) {
                for (let c = 0; c < cur.cells.length; c++) {
                  if (cur.cells[c]) {
                    prev[c] = prev[c] ? joinWrappedText(prev[c], cur.cells[c]) : cur.cells[c];
                  }
                }
              } else {
                mergedRows.push(cur.cells);
              }
            }
          }

          if (mergedRows.length >= 2) {
            // Check if first row looks like a header row (short labels)
            const firstRow = mergedRows[0];
            const looksLikeHeader = firstRow.every((c) => c.length > 0 && c.length <= 16);
            if (looksLikeHeader) {
              tables.push({
                headers: firstRow,
                rows: mergedRows.slice(1),
              });
            } else {
              const defaultHeaders =
                majorCols.length === 2
                  ? ['항목', '내용']
                  : majorCols.length === 3
                    ? ['구분', '항목', '내용']
                    : firstRow.map((_, idx) => `항목 ${idx + 1}`);
              tables.push({
                headers: defaultHeaders,
                rows: mergedRows,
              });
            }
            i = j;
            continue;
          }
        }
      }
    }

    // Check if this starts a code example block
    if (/^예제\s*\d*/.test(ln.text) || isCodeLine(ln.text)) {
      let title = '';
      let j = i;
      if (/^예제\s*\d*/.test(ln.text)) {
        title = ln.text;
        j++;
      }
      const codeLines = [];
      while (j < allLines.length) {
        const cur = allLines[j];
        if (
          isCodeLine(cur.text) ||
          /^결과\b/.test(cur.text) ||
          (codeLines.length > 0 && (cur.xMin >= 6 || /[;{}()=<>]/.test(cur.text)) && !/^[•\-▶]/.test(cur.text) && !/^형식\s*\d*/.test(cur.text) && !/^예제\s*\d*/.test(cur.text))
        ) {
          codeLines.push(cur.text);
          j++;
          if (/^결과\b/.test(cur.text)) break;
        } else {
          break;
        }
      }
      if (codeLines.length >= 2) {
        codeExamples.push({
          language: detectCodeLanguage(codeLines, subjectId),
          ...(title ? { title } : {}),
          code: codeLines.join('\n'),
        });
        i = j;
        continue;
      }
    }

    // Normal bullet or paragraph line
    const txt = ln.text;
    const isBulletStart = /^[•\-▶▸▪▫]/.test(txt) || /^\d+\.\s/.test(txt) || /^[①②③④⑤⑥⑦⑧⑨⑩]/.test(txt);
    const nextLn = allLines[i + 1];
    const dyNext = nextLn ? Math.abs(ln.y - nextLn.y) : 99;
    const isSubheading =
      ln.xMin <= 3 &&
      ln.xMax < 195 &&
      ln.hMax >= 10.5 &&
      txt.length <= 32 &&
      !isBulletStart &&
      !/[.,:;?!]$/.test(txt) &&
      dyNext >= 17.5;

    if (isBulletStart) {
      const cleaned = txt.replace(/^[•\-▶▸▪▫]\s*/, '').trim();
      bullets.push(cleaned);
    } else if (isSubheading) {
      bullets.push(`[${txt}]`);
    } else if (bullets.length > 0 && ln.xMin >= 6) {
      // Continuation of previous bullet
      bullets[bullets.length - 1] = joinWrappedText(bullets[bullets.length - 1], txt);
    } else if (bullets.length === 0) {
      if (paragraphs.length === 0) {
        paragraphs.push(txt);
      } else {
        const prevLn = allLines[i - 1];
        const dy = prevLn ? Math.abs(prevLn.y - ln.y) : 99;
        if (dy <= 18.5) {
          paragraphs[paragraphs.length - 1] = joinWrappedText(paragraphs[paragraphs.length - 1], txt);
        } else {
          paragraphs.push(txt);
        }
      }
    } else {
      // Subsequent non-bullet paragraph after bullets
      const prevLn = allLines[i - 1];
      const dy = prevLn ? Math.abs(prevLn.y - ln.y) : 99;
      if (dy <= 18 && bullets.length > 0 && !/^\[.+\]$/.test(bullets[bullets.length - 1])) {
        bullets[bullets.length - 1] = joinWrappedText(bullets[bullets.length - 1], txt);
      } else {
        bullets.push(txt);
      }
    }
    i++;
  }

  let summary = paragraphs.join(' ').trim();
  const cleanBullets = bullets.map((b) => cleanPuaAndMarkdown(b)).filter(Boolean);
  if (!summary && cleanBullets.length > 0) {
    summary = cleanBullets.find((b) => !/^\[.+\]$/.test(b)) || cleanBullets[0];
  }
  if (!summary && tables.length > 0) {
    const firstColItems = tables[0].rows
      .map((r) => r[0])
      .filter((x) => x && x.length <= 28)
      .slice(0, 5);
    if (firstColItems.length > 0) {
      summary = `주요 항목: ${firstColItems.join(', ')}`;
    }
  }

  return {
    summary: cleanPuaAndMarkdown(summary),
    bullets: cleanBullets,
    tables: tables.length ? tables : undefined,
    codeExamples: codeExamples.length ? codeExamples : undefined,
  };
}

async function main() {
  const pdfjs = await import(PDFJS_MODULE);
  const doc = await pdfjs.getDocument({
    url: pathToFileURL(PDF_PATH).href,
    verbosity: 0,
  }).promise;

  // Step 1: Collect all column streams (pages 4..116, left then right)
  const columns = [];
  for (let p = 4; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const raw = tc.items
      .filter((it) => it.str && it.str.trim().length > 0)
      .map((it) => ({
        x: it.transform[4],
        y: it.transform[5],
        w: it.width,
        h: it.height,
        s: it.str,
      }))
      .filter((it) => it.y < 800 && it.y > 75);

    const leftItems = raw
      .filter((it) => it.x < COL_SPLIT_X)
      .map((it) => ({ ...it, x: it.x - LEFT_COL_ORIGIN }));
    const rightItems = raw
      .filter((it) => it.x >= COL_SPLIT_X)
      .map((it) => ({ ...it, x: it.x - RIGHT_COL_ORIGIN }));

    columns.push({ page: p, col: 0, items: leftItems });
    columns.push({ page: p, col: 1, items: rightItems });
  }

  // Step 2: Strip subject banners and detect all 핵심 badges
  const concepts = [];
  let currentConcept = null;

  for (const col of columns) {
    let items = col.items;
    if (SUBJECT_BANNERS.has(`${col.page}:${col.col}`)) {
      items = items.filter((it) => it.y < 760);
    }

    // Find all '핵심' badges in this column, sorted top-to-bottom (descending y)
    const badges = [];
    for (const it of items) {
      if (it.s.trim() === '핵심' && it.x >= 0 && it.x <= 20 && it.h >= 7 && it.h <= 12) {
        // Find 3-digit number next to it
        const numItems = items
          .filter(
            (o) =>
              Math.abs(o.y - it.y) <= 6 &&
              o.x > it.x + 8 &&
              o.x < it.x + 55 &&
              /^\d{1,3}$/.test(o.s.trim())
          )
          .sort((a, b) => a.x - b.x);
        const numStr = numItems.map((o) => o.s.trim()).join('');
        const num = parseInt(numStr, 10);
        if (!isNaN(num) && num >= 1 && num <= 376) {
          badges.push({ num, y: it.y, x: it.x });
        }
      }
    }
    badges.sort((a, b) => b.y - a.y);

    if (badges.length === 0) {
      if (currentConcept && items.length > 0) {
        currentConcept.rawChunks.push({ page: col.page, col: col.col, items });
      }
      continue;
    }

    // Items above the first badge belong to previous concept
    const firstTop = badges[0].y + 30;
    const aboveFirst = items.filter((it) => it.y > firstTop);
    if (currentConcept && aboveFirst.length > 0) {
      currentConcept.rawChunks.push({ page: col.page, col: col.col, items: aboveFirst });
    }

    for (let bIdx = 0; bIdx < badges.length; bIdx++) {
      const badge = badges[bIdx];
      const upperBound = badge.y + 30;
      const lowerBound = bIdx + 1 < badges.length ? badges[bIdx + 1].y + 30 : 0;

      const slice = items.filter((it) => it.y <= upperBound && it.y > lowerBound);

      // Extract exam appearances (y in [badge.y + 10, badge.y + 30], x < 200, h <= 8.5)
      const appearanceItems = slice
        .filter((it) => it.y >= badge.y + 10 && it.y <= badge.y + 30 && it.x < 200 && it.h <= 8.5)
        .sort((a, b) => a.x - b.x);
      const appearanceStr = appearanceItems.map((it) => it.s).join(' ');
      const examAppearances = appearanceStr.match(/\d{2}\.\d{1,2}/g) || [];

      // Extract title items: x >= 60 && x <= 228, y in [badge.y - 16, badge.y + 15]
      const titleItems = slice.filter(
        (it) =>
          it.x >= 60 &&
          it.x <= 228 &&
          it.y >= badge.y - 16 &&
          it.y <= badge.y + 15 &&
          it.h >= 10
      );
      const titleLines = groupIntoLines(titleItems, 4);
      const title = cleanPuaAndMarkdown(titleLines.map((l) => l.text).join(' '));

      // Header bottom y: below badge and title
      const titleMinY = titleItems.length ? Math.min(...titleItems.map((t) => t.y)) : badge.y - 6;
      const bodyTop = Math.min(badge.y - 14, titleMinY - 8);

      const bodyItems = slice.filter((it) => it.y < bodyTop);

      currentConcept = {
        id: `core-${String(badge.num).padStart(3, '0')}`,
        number: badge.num,
        subjectId: getSubjectId(badge.num),
        title,
        pageNumber: col.page,
        examAppearances,
        importanceStars: getImportanceStars(examAppearances.length),
        rawChunks: bodyItems.length ? [{ page: col.page, col: col.col, items: bodyItems }] : [],
      };
      concepts.push(currentConcept);
    }
  }

  // Sort by number 1..376
  concepts.sort((a, b) => a.number - b.number);

  // Load optional supplements from scripts/supplements/*.json
  const supplements = {};
  if (fs.existsSync(SUPPLEMENTS_DIR)) {
    for (const file of fs.readdirSync(SUPPLEMENTS_DIR).filter((f) => f.endsWith('.json')).sort()) {
      const part = JSON.parse(fs.readFileSync(path.join(SUPPLEMENTS_DIR, file), 'utf8'));
      for (const [k, v] of Object.entries(part)) {
        supplements[k] = {
          explanation: cleanPuaAndMarkdown(v.explanation),
          ...(v.memoryTip ? { memoryTip: cleanPuaAndMarkdown(v.memoryTip) } : {}),
          ...(v.examTrap ? { examTrap: cleanPuaAndMarkdown(v.examTrap) } : {}),
        };
      }
    }
  }

  const finalConcepts = concepts.map((c) => {
    const parsed = parseConceptBody(c.rawChunks, c.subjectId);
    const keywords = extractKeywords(c.title, parsed.summary, parsed.bullets, parsed.tables);
    const out = {
      id: c.id,
      number: c.number,
      subjectId: c.subjectId,
      title: c.title,
      examAppearances: c.examAppearances,
      importanceStars: c.importanceStars,
      summary: parsed.summary || c.title,
      bullets: parsed.bullets,
      ...(parsed.tables ? { tables: parsed.tables } : {}),
      ...(parsed.codeExamples ? { codeExamples: parsed.codeExamples } : {}),
      keywords,
      ...(supplements[c.id] ? { supplement: supplements[c.id] } : {}),
      pageNumber: c.pageNumber,
    };
    return out;
  });

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(finalConcepts, null, 2), 'utf8');

  // Print stats
  const starDist = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const subjDist = {};
  let withTables = 0;
  let withCode = 0;
  let withSupp = 0;
  let emptyTitle = 0;
  let emptySummary = 0;
  for (const c of finalConcepts) {
    starDist[c.importanceStars]++;
    subjDist[c.subjectId] = (subjDist[c.subjectId] || 0) + 1;
    if (c.tables?.length) withTables++;
    if (c.codeExamples?.length) withCode++;
    if (c.supplement) withSupp++;
    if (!c.title) emptyTitle++;
    if (!c.summary) emptySummary++;
  }
  console.log(`Extracted ${finalConcepts.length} concepts -> ${OUT_PATH}`);
  console.log('By subject:', subjDist);
  console.log('By stars:', starDist);
  console.log(`Tables: ${withTables}, Code: ${withCode}, Supplements: ${withSupp}, EmptyTitle: ${emptyTitle}, EmptySummary: ${emptySummary}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
