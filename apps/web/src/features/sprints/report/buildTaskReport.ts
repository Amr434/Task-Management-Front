import jsPDF from 'jspdf';
import bidiFactory from 'bidi-js';
import { fromDayKey, dayKeyOf } from '@task/core/features/sprints/dates';
import { plainDescription } from '@task/core/features/sprints/report';
import { PRIORITY_META, TaskItem, TaskStatus, toPriority, userDisplayName } from '@task/core/features/tasks/types';

/**
 * The sprint PDF report: a header with the range and a status summary, then a
 * table of the tasks (name, assignee, status, priority, due date, description)
 * that repeats its header row on every page.
 *
 * Latin-only reports use jsPDF's built-in Helvetica. When any text is Arabic,
 * the caller passes IBM Plex Sans Arabic (Latin + Arabic, see
 * public/fonts/ibm-plex-sans-arabic) and the whole report uses it: jsPDF then
 * shapes the Arabic letters (its arabic plugin) and embeds only the glyphs
 * used. Display order comes from bidi-js, a full Unicode bidi implementation:
 * jsPDF's own engine misplaces brackets around Arabic inside English text.
 * Cells whose text starts in Arabic are right-aligned.
 */

// Base64 TTF data for the Arabic-capable font.
export interface ReportFonts {
  regular: string;
  bold: string;
}

const ARABIC = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const STRONG = /[A-Za-z\u00C0-\u024F\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;

// True when the text contains any Arabic letter.
export const hasArabic = (text: string | null | undefined): boolean => !!text && ARABIC.test(text);

// True when the first strong (directional) character is right-to-left.
const startsRtl = (text: string): boolean => {
  const m = STRONG.exec(text);
  return !!m && /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/.test(m[0]);
};

const RTL_CHAR = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;

// A wrapped line and the direction of the paragraph it came from.
interface Line {
  text: string;
  rtl: boolean;
}

const bidi = bidiFactory();

// A line in logical (typed) order -> the left-to-right order to draw it in,
// with brackets mirrored inside right-to-left runs (Unicode bidi algorithm).
export function toVisualOrder(text: string, rtl: boolean): string {
  const levels = bidi.getEmbeddingLevels(text, rtl ? 'rtl' : 'ltr');
  const chars = text.split('');
  for (const [i, mirrored] of bidi.getMirroredCharactersMap(text, levels.levels)) chars[i] = mirrored;
  for (const [start, end] of bidi.getReorderSegments(text, levels)) {
    chars.splice(start, end - start + 1, ...chars.slice(start, end + 1).reverse());
  }
  return chars.join('');
}

// Tells jsPDF the text is already in display order, so its own bidi engine
// leaves it alone.
const VISUAL = { isInputVisual: true, isOutputVisual: true, isInputRtl: false, isOutputRtl: false };

// Right-to-left text is shaped first (contextual letter forms depend on the
// typed order), then put in display order.
function drawLine(pdf: jsPDF, line: Line, x: number, y: number, opts: Record<string, unknown> = {}) {
  if (!RTL_CHAR.test(line.text)) {
    pdf.text(line.text, x, y, opts);
    return;
  }
  const shaped = (pdf as unknown as { processArabic: (s: string) => string }).processArabic(line.text);
  const visual = toVisualOrder(shaped, line.rtl);

  // pdf.text shapes its input once more, and would fuse a lam and an alef that
  // only became neighbours through reordering ("باللغة" -> "بلاللغة"). Real
  // lam-alef ligatures were already formed above, so split at those spots and
  // draw the pieces side by side.
  const pieces = splitAtFalseLigatures(visual);
  if (pieces.length === 1) {
    pdf.text(visual, x, y, { ...opts, ...VISUAL });
    return;
  }
  const { align, ...rest } = opts as { align?: string };
  const widths = pieces.map((p) => pdf.getTextWidth(p));
  const total = widths.reduce((a, b) => a + b, 0);
  let cx = align === 'right' ? x - total : x;
  pieces.forEach((piece, i) => {
    pdf.text(piece, cx, y, { ...rest, ...VISUAL });
    cx += widths[i];
  });
}

const LAM_FORMS = new Set([0xfedf, 0xfee0]);
const ALEF_FORMS = new Set([0xfe82, 0xfe84, 0xfe88, 0xfe8e]);

function splitAtFalseLigatures(text: string): string[] {
  const out: string[] = [];
  let start = 0;
  for (let i = 0; i < text.length - 1; i++) {
    if (LAM_FORMS.has(text.charCodeAt(i)) && ALEF_FORMS.has(text.charCodeAt(i + 1))) {
      out.push(text.slice(start, i + 1));
      start = i + 1;
    }
  }
  out.push(text.slice(start));
  return out;
}

// Wraps text to a width paragraph by paragraph, so an English paragraph and an
// Arabic one in the same description each keep their own direction.
function wrap(pdf: jsPDF, text: string, width: number): Line[] {
  const out: Line[] = [];
  let previous = false;
  for (const paragraph of text.split('\n')) {
    const rtl: boolean = STRONG.test(paragraph) ? startsRtl(paragraph) : previous;
    previous = rtl;
    const parts = paragraph === '' ? [''] : (pdf.splitTextToSize(paragraph, width) as string[]);
    for (const part of parts) out.push({ text: part, rtl });
  }
  return out;
}

export interface ReportStatus {
  label: string;
  color: string;
}

export interface TaskReportInput {
  projectName: string;
  spaceName?: string;
  from: string; // day key, inclusive
  to: string; // day key, inclusive
  sprintName?: string;
  generatedBy?: string;
  tasks: TaskItem[];
  statusOf: (task: TaskItem) => ReportStatus;
  // Needed when any of the text above is Arabic; see hasArabic.
  fonts?: ReportFonts;
}

const PRIORITY_LABEL: Record<number, string> = { 3: 'Urgent', 2: 'High', 1: 'Normal', 0: 'Low' };

const MARGIN = 12;
const ACCENT: [number, number, number] = [123, 104, 238];
const INK: [number, number, number] = [31, 35, 41];
const MUTED: [number, number, number] = [96, 104, 115];
const LINE: [number, number, number] = [226, 229, 234];
const ZEBRA: [number, number, number] = [248, 248, 251];

const DESC_MAX_LINES = 7;

const COLUMNS = [
  { key: 'num', title: '#', width: 12 },
  { key: 'name', title: 'Task', width: 58 },
  { key: 'assignee', title: 'Assignee', width: 38 },
  { key: 'status', title: 'Status', width: 28 },
  { key: 'priority', title: 'Priority', width: 20 },
  { key: 'due', title: 'Due date', width: 24 },
  { key: 'desc', title: 'Description', width: 0 }, // takes the rest
] as const;

const longDate = (key: string) =>
  fromDayKey(key).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

const hexToRgb = (hex: string): [number, number, number] => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return MUTED;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

export function buildTaskReportPdf(input: TaskReportInput): jsPDF {
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  let FONT = 'helvetica';
  if (input.fonts) {
    pdf.addFileToVFS('IBMPlexSansArabic-Regular.ttf', input.fonts.regular);
    pdf.addFont('IBMPlexSansArabic-Regular.ttf', 'PlexArabic', 'normal');
    pdf.addFileToVFS('IBMPlexSansArabic-Bold.ttf', input.fonts.bold);
    pdf.addFont('IBMPlexSansArabic-Bold.ttf', 'PlexArabic', 'bold');
    FONT = 'PlexArabic';
  }
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const tableW = pageW - MARGIN * 2;
  const fixed = COLUMNS.reduce((sum, c) => sum + c.width, 0);
  const widths = COLUMNS.map((c) => (c.width === 0 ? tableW - fixed : c.width));

  const tasks = [...input.tasks].sort((a, b) => {
    const da = a.dueDate ?? '';
    const db = b.dueDate ?? '';
    return da.localeCompare(db) || b.priority - a.priority || a.id - b.id;
  });

  // ---- Header ----
  pdf.setFillColor(...ACCENT);
  pdf.rect(0, 0, pageW, 3, 'F');

  pdf.setTextColor(...INK);
  pdf.setFont(FONT, 'bold');
  pdf.setFontSize(18);
  const say = (text: string, x: number, y: number, opts: Record<string, unknown> = {}) =>
    drawLine(pdf, { text, rtl: startsRtl(text) }, x, y, opts);
  say(input.sprintName ? `Sprint report: ${input.sprintName}` : 'Task report', MARGIN, 16);

  pdf.setFont(FONT, 'normal');
  pdf.setFontSize(10);
  pdf.setTextColor(...MUTED);
  const where = [input.spaceName, input.projectName].filter(Boolean).join(' / ');
  say(where, MARGIN, 23);
  pdf.text(`Due between ${longDate(input.from)} and ${longDate(input.to)}`, MARGIN, 28.5);

  const now = new Date();
  const stamp = `Generated ${now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} ${now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`;
  say(input.generatedBy ? `${stamp} by ${input.generatedBy}` : stamp, pageW - MARGIN, 16, { align: 'right' });

  // ---- Summary chips: total, then one per status ----
  const counts = new Map<string, { status: ReportStatus; n: number }>();
  for (const task of tasks) {
    const status = input.statusOf(task);
    const entry = counts.get(status.label) ?? { status, n: 0 };
    entry.n += 1;
    counts.set(status.label, entry);
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const overdue = tasks.filter((task) => {
    const key = dayKeyOf(task.dueDate);
    return key !== null && fromDayKey(key) < today && task.status !== TaskStatus.Complete;
  }).length;

  let chipX = MARGIN;
  const chipY = 34;
  const chip = (label: string, color: [number, number, number]) => {
    pdf.setFontSize(9);
    const w = pdf.getTextWidth(label) + 9;
    pdf.setDrawColor(...LINE);
    pdf.setFillColor(255, 255, 255);
    pdf.roundedRect(chipX, chipY, w, 7, 1.5, 1.5, 'FD');
    pdf.setFillColor(...color);
    pdf.circle(chipX + 3, chipY + 3.5, 1.1, 'F');
    pdf.setTextColor(...INK);
    pdf.text(label, chipX + 5.5, chipY + 4.8);
    chipX += w + 3;
  };
  chip(`${tasks.length} task${tasks.length === 1 ? '' : 's'}`, ACCENT);
  for (const { status, n } of counts.values()) chip(`${n} ${status.label}`, hexToRgb(status.color));
  if (overdue > 0) chip(`${overdue} overdue`, [226, 68, 92]);

  // ---- Table ----
  const headerH = 8;
  const pad = 2;
  const lineH = 3.9;
  let y = 46;

  const drawHeaderRow = () => {
    pdf.setFillColor(242, 240, 255);
    pdf.rect(MARGIN, y, tableW, headerH, 'F');
    pdf.setFont(FONT, 'bold');
    pdf.setFontSize(8.5);
    pdf.setTextColor(...MUTED);
    let x = MARGIN;
    COLUMNS.forEach((c, i) => {
      pdf.text(c.title.toUpperCase(), x + pad, y + 5.3);
      x += widths[i];
    });
    y += headerH;
  };

  const newPage = () => {
    pdf.addPage();
    y = MARGIN;
    drawHeaderRow();
  };

  drawHeaderRow();

  if (tasks.length === 0) {
    pdf.setFont(FONT, input.fonts ? 'normal' : 'italic');
    pdf.setFontSize(10);
    pdf.setTextColor(...MUTED);
    pdf.text('No tasks are due in this range.', MARGIN + pad, y + 8);
  }

  tasks.forEach((task, index) => {
    pdf.setFont(FONT, 'normal');
    pdf.setFontSize(9);
    const status = input.statusOf(task);
    const priority = toPriority(task.priority);
    const assignees = (task.assignees ?? []).map(userDisplayName).join(', ') || 'Unassigned';
    const dueKey = dayKeyOf(task.dueDate);

    let desc = wrap(pdf, plainDescription(task.description) || '-', widths[6] - pad * 2);
    if (desc.length > DESC_MAX_LINES) {
      const last = desc[DESC_MAX_LINES - 1];
      desc = [...desc.slice(0, DESC_MAX_LINES - 1), { ...last, text: `${last.text} ...` }];
    }

    pdf.setFont(FONT, 'bold');
    const name = wrap(pdf, task.title, widths[1] - pad * 2);
    pdf.setFont(FONT, 'normal');
    const people = wrap(pdf, assignees, widths[2] - pad * 2);
    const statusLines = wrap(pdf, status.label, widths[3] - pad * 2 - 3);

    const lines = Math.max(name.length, people.length, statusLines.length, desc.length, 1);
    const rowH = lines * lineH + pad * 2 + 0.6;

    if (y + rowH > pageH - MARGIN - 6) newPage();

    if (index % 2 === 1) {
      pdf.setFillColor(...ZEBRA);
      pdf.rect(MARGIN, y, tableW, rowH, 'F');
    }
    pdf.setDrawColor(...LINE);
    pdf.line(MARGIN, y + rowH, MARGIN + tableW, y + rowH);

    const top = y + pad + 2.9;
    let x = MARGIN;
    const cell = (i: number) => { const left = x + pad; x += widths[i]; return left; };
    // Right-to-left lines hug the right edge of their cell, the way they read.
    const writeAt = (lines: Line[], left: number, width: number) => {
      lines.forEach((line, n) => {
        const yy = top + n * lineH;
        if (line.rtl) drawLine(pdf, line, left + width, yy, { align: 'right' });
        else drawLine(pdf, line, left, yy);
      });
    };
    const write = (lines: Line[], i: number) => writeAt(lines, cell(i), widths[i] - pad * 2);

    pdf.setTextColor(...MUTED);
    pdf.text(`#${task.id}`, cell(0), top);

    pdf.setTextColor(...INK);
    pdf.setFont(FONT, 'bold');
    write(name, 1);
    pdf.setFont(FONT, 'normal');

    write(people, 2);

    const sx = cell(3);
    pdf.setFillColor(...hexToRgb(status.color));
    pdf.circle(sx + 1.1, top - 1.1, 1.1, 'F');
    writeAt(statusLines, sx + 3.4, widths[3] - pad * 2 - 3.4);

    const px = cell(4);
    pdf.setTextColor(...hexToRgb(PRIORITY_META[priority]?.color ?? '#606873'));
    pdf.text(PRIORITY_LABEL[priority] ?? 'Low', px, top);

    const overdueRow = dueKey !== null && fromDayKey(dueKey) < today && task.status !== TaskStatus.Complete;
    if (overdueRow) pdf.setTextColor(226, 68, 92); else pdf.setTextColor(...INK);
    pdf.text(dueKey ? longDate(dueKey) : '-', cell(5), top);

    pdf.setTextColor(...MUTED);
    write(desc, 6);

    y += rowH;
  });

  // ---- Footer on every page ----
  const pages = pdf.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    pdf.setPage(p);
    pdf.setFont(FONT, 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(...MUTED);
    say(input.projectName, MARGIN, pageH - 6);
    pdf.text(`Page ${p} of ${pages}`, pageW - MARGIN, pageH - 6, { align: 'right' });
  }

  return pdf;
}

export const reportFileName = (projectName: string, from: string, to: string) => {
  const safe = projectName.replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-') || 'project';
  return `${safe}-report-${from}-to-${to}.pdf`;
};
