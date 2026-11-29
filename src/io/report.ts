import { templateLabel } from '../model/boards';
import { AREA_EXPLANATIONS, computeEstimates } from '../model/estimates';
import { detectJoints } from '../model/joints';
import type { Store } from '../model/Store';
import { downloadBlob } from '../utils/download';
import { formatArea } from '../utils/format';

const BASE_NAME = 'woodworkshop3d';
/** A4 portrait, in mm. */
const PAGE = { width: 210, height: 297, margin: 15 };
/** Paper width (mm) of the longest board drawing. */
const DRAWING_MAX = 60;
const LINE = 5;

/** Downloads the Estimates tab as a PDF (jsPDF is loaded on demand). */
export async function exportReport(store: Store): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const project = store.state;
  const estimates = computeEstimates(project, detectJoints(project));
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const right = PAGE.width - PAGE.margin;
  let y = PAGE.margin;
  const ensure = (height: number) => {
    if (y + height <= PAGE.height - PAGE.margin) return;
    pdf.addPage();
    y = PAGE.margin;
  };
  const heading = (text: string) => {
    ensure(LINE * 3);
    y += LINE;
    pdf.setFont('helvetica', 'bold').setFontSize(12).text(text, PAGE.margin, y);
    y += LINE + 1;
    pdf.setFont('helvetica', 'normal').setFontSize(10);
  };
  const paragraph = (text: string, size = 10) => {
    pdf.setFontSize(size);
    const lines = pdf.splitTextToSize(text, right - PAGE.margin) as string[];
    ensure(lines.length * LINE);
    pdf.text(lines, PAGE.margin, y);
    y += lines.length * (size * 0.45);
    pdf.setFontSize(10);
  };

  pdf
    .setFont('helvetica', 'bold')
    .setFontSize(16)
    .text('Woodworkshop3D report', PAGE.margin, y + 2);
  pdf
    .setFont('helvetica', 'normal')
    .setFontSize(9)
    .text(new Date().toLocaleDateString(), right, y + 2, { align: 'right' });
  y += LINE * 2;

  heading('Summary');
  const fastenerTotal = estimates.fasteners.reduce((sum, [, n]) => sum + n, 0);
  paragraph(`Boards: ${project.boards.length}    Fasteners: ${fastenerTotal}`);
  y += 1;
  paragraph(`Board area: ${formatArea(estimates.boardArea)}`);
  paragraph(AREA_EXPLANATIONS.board, 8);
  y += 1;
  paragraph(`Paint area: ${formatArea(estimates.paintArea)}`);
  paragraph(AREA_EXPLANATIONS.paint, 8);

  heading('Cut list (mm)');
  const longest = Math.max(1, ...estimates.cutList.flatMap((g) => g.items.map((i) => i.length)));
  const scale = DRAWING_MAX / longest;
  for (const group of estimates.cutList) {
    ensure(LINE * 2);
    pdf
      .setFont('helvetica', 'bold')
      .text(`${templateLabel(group.template)}  ·  ${formatArea(group.area)}`, PAGE.margin, y);
    pdf.setFont('helvetica', 'normal');
    y += LINE;
    for (const item of group.items) {
      const height = Math.max(1, item.width * scale);
      ensure(Math.max(height, LINE) + 3);
      pdf.rect(PAGE.margin, y - 3, Math.max(1, item.length * scale), height);
      const x = PAGE.margin + DRAWING_MAX + 6;
      pdf.text(`${item.length} × ${item.width}`, x, y);
      pdf.text(`× ${item.names.length}`, x + 35, y);
      pdf.setTextColor(110).text(item.names.join(', '), x + 50, y, { maxWidth: right - x - 50 });
      pdf.setTextColor(0);
      y += Math.max(height, LINE) + 3;
    }
    y += 2;
  }

  heading('Fasteners');
  if (!estimates.fasteners.length) paragraph('No fastener: no joint, or glue only.');
  for (const [reference, quantity] of estimates.fasteners) {
    ensure(LINE);
    pdf.text(reference, PAGE.margin, y);
    pdf.text(`× ${quantity}`, PAGE.margin + 70, y);
    y += LINE;
  }
  downloadBlob(pdf.output('blob'), `${BASE_NAME}-report.pdf`);
}

const csvCell = (value: string | number) => `"${String(value).replaceAll('"', '""')}"`;

/** Cut list as CSV, for a spreadsheet or a cutting optimiser. */
export function exportCutListCsv(store: Store): void {
  const project = store.state;
  const { cutList } = computeEstimates(project, detectJoints(project));
  const rows = [['Board', 'Material', 'Thickness (mm)', 'Length (mm)', 'Width (mm)', 'Quantity', 'Names']];
  for (const { template, items } of cutList) {
    for (const item of items) {
      rows.push([
        template.name,
        template.material,
        String(item.thickness),
        String(item.length),
        String(item.width),
        String(item.names.length),
        item.names.join(', '),
      ]);
    }
  }
  const csv = rows.map((row) => row.map(csvCell).join(',')).join('\n');
  downloadBlob(new Blob([csv], { type: 'text/csv' }), `${BASE_NAME}-cut-list.csv`);
}
