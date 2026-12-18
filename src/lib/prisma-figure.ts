import { buildDualFlow } from "@/lib/dual-screening";
import type { ScreeningRecord } from "@/lib/screening";

// The PRISMA-ScR flow as a standalone figure, for the manuscript.

const PAD = 14;
const LINE = 20;
const GAP = 34;
const LABEL = { x: 12, width: 36 };
const MAIN = { x: 68, width: 360 };
const SIDE = { x: 474, width: 414 };
const WIDTH = SIDE.x + SIDE.width + 12;

const BLUE = { fill: "#c9dcf2", stroke: "#2f5f93" };
const ORANGE = { fill: "#fbdcc0", stroke: "#9a4d17" };

const escape = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Breaks a line so it fits inside a box (about 8px per character at 15px).
function wrap(text: string, max: number): string[] {
  const lines: string[] = [""];
  // "(n = 12)" is kept on one line.
  for (const word of text.replace(/\(n = /g, "(n\u00a0=\u00a0").split(" ")) {
    const current = lines[lines.length - 1];
    if (!current) lines[lines.length - 1] = word;
    else if (current.length + word.length < max) lines[lines.length - 1] = `${current} ${word}`;
    else lines.push(word);
  }
  return lines.map((line) => line.replace(/\u00a0/g, " "));
}

// A null value is a stage that has not started yet.
type Cell = { title: string; value: number | null; lines?: string[] };
type Row = { stage: string; main: Cell; side?: Cell };

export function buildPrismaSvg(records: ScreeningRecord[], criteria: Array<{ code: string; text: string }> = []): string {
  const flow = buildDualFlow(records);
  const taStarted = flow.taPending < flow.toScreen;
  const ftStarted = flow.ftPending < flow.fullText;
  const ta = (value: number) => (taStarted ? value : null);
  const ft = (value: number) => (ftStarted ? value : null);
  const reason = (code: string) => criteria.find((item) => item.code === code)?.text;

  const rows: Row[] = [
    {
      stage: "Identification",
      main: { title: "Records identified", value: flow.identified, lines: flow.bySource.map((s) => `${s.source} (n = ${s.count})`) },
      side: { title: "Duplicate records removed before screening", value: flow.duplicates },
    },
    {
      stage: "Screening",
      main: { title: "Records screened", value: flow.toScreen },
      side: { title: "Records excluded", value: ta(flow.taExcluded) },
    },
    {
      stage: "Screening",
      main: { title: "Reports sought for retrieval", value: ta(flow.fullText) },
      side: { title: "Reports not retrieved", value: ta(flow.notRetrieved) },
    },
    {
      stage: "Screening",
      main: { title: "Reports assessed for eligibility", value: ta(flow.assessed) },
      side: {
        title: "Reports excluded",
        value: ft(flow.ftExcluded),
        lines: flow.ftExcludedByCode.map((item) =>
          `${[item.code || "No criterion", reason(item.code)].filter(Boolean).join(": ")} (n = ${item.count})`),
      },
    },
    {
      stage: "Included",
      main: {
        title: "Studies included in the review",
        value: ft(flow.included),
        lines: ftStarted ? [`L1: ${flow.includedL1} · L2: ${flow.includedL2}`] : [],
      },
    },
  ];

  const textOf = (cell: Cell, width: number) => {
    const max = Math.floor((width - PAD * 2) / 8);
    return [`${cell.title} (n = ${cell.value ?? "–"})`, ...(cell.lines ?? [])].flatMap((line) => wrap(line, max));
  };

  const parts: string[] = [];
  const box = (column: typeof MAIN, y: number, height: number, cell: Cell, color: typeof BLUE) => {
    const lines = textOf(cell, column.width);
    const dashed = cell.value == null ? ` stroke-dasharray="5 4" opacity="0.55"` : "";
    const top = y + (height - lines.length * LINE) / 2 + 15;
    parts.push(`<g${dashed}><rect x="${column.x}" y="${y}" width="${column.width}" height="${height}" fill="${color.fill}" stroke="${color.stroke}" stroke-width="1.5"/></g>`);
    lines.forEach((line, i) => parts.push(
      `<text x="${column.x + column.width / 2}" y="${top + i * LINE}" text-anchor="middle"${cell.value == null ? ` fill="#666"` : ""}>${escape(line)}</text>`,
    ));
  };
  const arrow = (x1: number, y1: number, x2: number, y2: number) =>
    parts.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#000" stroke-width="1.5" marker-end="url(#arrow)"/>`);

  parts.push(`<rect x="${MAIN.x}" y="12" width="${WIDTH - MAIN.x - 12}" height="34" rx="6" fill="#9dbce0" stroke="${BLUE.stroke}"/>`);
  parts.push(`<text x="${(MAIN.x + WIDTH - 12) / 2}" y="34" text-anchor="middle" font-weight="bold">Identification of studies via databases and registers</text>`);

  let y = 62;
  const stages = new Map<string, { top: number; bottom: number }>();
  rows.forEach((row, index) => {
    const height = Math.max(
      textOf(row.main, MAIN.width).length,
      row.side ? textOf(row.side, SIDE.width).length : 0,
      // Tall enough for the vertical stage label.
      row.stage === "Screening" ? 2 : 5,
    ) * LINE + PAD * 2;
    box(MAIN, y, height, row.main, BLUE);
    if (row.side) {
      box(SIDE, y, height, row.side, ORANGE);
      arrow(MAIN.x + MAIN.width, y + height / 2, SIDE.x, y + height / 2);
    }
    if (index < rows.length - 1) arrow(MAIN.x + MAIN.width / 2, y + height, MAIN.x + MAIN.width / 2, y + height + GAP);
    stages.set(row.stage, { top: stages.get(row.stage)?.top ?? y, bottom: y + height });
    y += height + GAP;
  });

  for (const [stage, { top, bottom }] of stages) {
    const x = LABEL.x + LABEL.width / 2;
    const middle = (top + bottom) / 2;
    parts.push(`<rect x="${LABEL.x}" y="${top}" width="${LABEL.width}" height="${bottom - top}" rx="8" fill="#9dbce0" stroke="${BLUE.stroke}"/>`);
    parts.push(`<text x="${x}" y="${middle}" text-anchor="middle" dominant-baseline="middle" font-weight="bold" transform="rotate(-90 ${x} ${middle})">${stage}</text>`);
  }

  const total = y - GAP + 12;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${total}" viewBox="0 0 ${WIDTH} ${total}" font-family="Arial, Helvetica, sans-serif" font-size="15">`
    + `<defs><marker id="arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z"/></marker></defs>`
    + `<rect width="100%" height="100%" fill="#fff"/>${parts.join("")}</svg>`;
}

function save(blob: Blob, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
}

export function downloadPrismaFigure(records: ScreeningRecord[], criteria: Array<{ code: string; text: string }>, format: "svg" | "png"): void {
  const svg = buildPrismaSvg(records, criteria);
  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  if (format === "svg") return save(blob, "prisma-scr-flow.svg");

  const image = new Image();
  const url = URL.createObjectURL(blob);
  image.onload = () => {
    // Three times the size, enough for print.
    const canvas = document.createElement("canvas");
    canvas.width = image.width * 3;
    canvas.height = image.height * 3;
    const context = canvas.getContext("2d");
    context?.drawImage(image, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((png) => { if (png) save(png, "prisma-scr-flow.png"); }, "image/png");
    URL.revokeObjectURL(url);
  };
  image.src = url;
}
