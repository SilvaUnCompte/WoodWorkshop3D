import type { jsPDF } from 'jspdf';
import { t } from '../i18n';
import { fastenerLabel, materialName, templateLabel, templateName } from '../i18n/labels';
import { cuttingPlans } from '../model/cutting';
import { computeEstimates, type CutItem } from '../model/estimates';
import { detectJoints } from '../model/joints';
import type { Store } from '../model/Store';
import { StepRenderer } from '../scene/StepRenderer';
import { buildManual } from '../ui/manualSteps';
import { downloadBlob } from '../utils/download';
import { formatArea, formatPrice } from '../utils/format';

const BASE_NAME = 'woodworkshop3d';
/** A4 portrait, in mm. */
const PAGE = { width: 210, height: 297, margin: 15 };
/** Paper width (mm) of the longest board drawing. */
const DRAWING_MAX = 60;
const LINE = 5;

/** Manual pictures: 3:2 like the build manual. */
const IMAGE = { width: 120, height: 80, pixels: [900, 600] as const };

/** Board outline and its cutouts, top left corner at (x, top). */
function drawBoard(
  pdf: jsPDF,
  x: number,
  top: number,
  item: Pick<CutItem, 'length' | 'width' | 'cutouts'>,
  scale: number,
) {
  pdf.rect(x, top, Math.max(1, item.length * scale), Math.max(1, item.width * scale));
  for (const ring of item.cutouts.flat()) {
    const points = ring.map(([u, v]) => [x + u * scale, top + v * scale]);
    const segments = points.slice(1).map(([px, py], i) => [px - points[i][0], py - points[i][1]]);
    pdf.lines(segments, points[0][0], points[0][1], [1, 1], 'S', true);
  }
}

/** Downloads the Estimates tab and the build manual as a PDF (jsPDF is loaded on demand). */
export async function exportReport(store: Store): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const project = store.state;
  const joints = detectJoints(project);
  const estimates = computeEstimates(project, joints);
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
    // The standard PDF fonts lack the narrow spaces Intl puts in numbers.
    const lines = pdf.splitTextToSize(text.replace(/[\u202f\u00a0]/g, ' '), right - PAGE.margin) as string[];
    ensure(lines.length * LINE);
    pdf.text(lines, PAGE.margin, y);
    y += lines.length * (size * 0.45);
    pdf.setFontSize(10);
  };

  pdf
    .setFont('helvetica', 'bold')
    .setFontSize(16)
    .text(t('report.title'), PAGE.margin, y + 2);
  pdf
    .setFont('helvetica', 'normal')
    .setFontSize(9)
    .text(new Date().toLocaleDateString(), right, y + 2, { align: 'right' });
  y += LINE * 2;

  heading(t('report.summary'));
  const fastenerTotal = estimates.fasteners.reduce((sum, [, n]) => sum + n, 0);
  paragraph(t('report.counts', { boards: project.boards.length, fasteners: fastenerTotal }));
  y += 1;
  paragraph(`${t('estimates.boardArea')}: ${formatArea(estimates.boardArea)}`);
  paragraph(t('estimates.boardAreaHelp'), 8);
  y += 1;
  paragraph(`${t('estimates.paintArea')}: ${formatArea(estimates.paintArea)}`);
  paragraph(t('estimates.paintAreaHelp'), 8);
  if (estimates.cost !== undefined) {
    y += 1;
    paragraph(`${t('estimates.cost')}: ${formatPrice(estimates.cost)}`);
    paragraph(t('estimates.costHelp'), 8);
  }

  heading(t('report.cutList'));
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
      drawBoard(pdf, PAGE.margin, y - 3, item, scale);
      const x = PAGE.margin + DRAWING_MAX + 6;
      pdf.text(`${item.length} × ${item.width}${item.adjusted ? ' *' : ''}`, x, y);
      pdf.text(`× ${item.names.length}`, x + 35, y);
      pdf.setTextColor(110).text(item.names.join(', '), x + 50, y, { maxWidth: right - x - 50 });
      pdf.setTextColor(0);
      y += Math.max(height, LINE) + 3;
    }
    y += 2;
  }
  if (estimates.cutList.some((g) => g.items.some((i) => i.adjusted)))
    paragraph(`* ${t('estimates.adjusted')}`, 8);

  const plans = cuttingPlans(project, joints);
  if (plans.length) {
    heading(t('plan.title'));
    paragraph(`${t('plan.kerf')}: ${project.kerf} mm`);
    const sheetScale = (right - PAGE.margin) / Math.max(...plans.map((p) => p.sheet.length));
    for (const plan of plans) {
      const summary = t('plan.summary', {
        count: plan.sheets.length,
        usage: Math.round(plan.usage * 100),
        cuts: plan.sheets.reduce((sum, sheet) => sum + sheet.cuts.length, 0),
      });
      ensure(LINE * 2);
      y += 2;
      pdf.setFont('helvetica', 'bold').text(templateLabel(plan.template), PAGE.margin, y);
      pdf.setFont('helvetica', 'normal');
      pdf.text(`${plan.sheet.length} × ${plan.sheet.width} mm · ${summary}`, PAGE.margin + 45, y);
      y += LINE;
      if (plan.oversized.length) paragraph(t('plan.oversized', { names: plan.oversized.join(', ') }), 8);
      for (const { pieces, cuts } of plan.sheets) {
        const height = plan.sheet.width * sheetScale;
        ensure(height + 3);
        pdf.setLineDashPattern([1, 1], 0).rect(PAGE.margin, y, plan.sheet.length * sheetScale, height);
        pdf.setLineDashPattern([], 0).setFontSize(6);
        for (const piece of pieces) {
          const [x, top] = [PAGE.margin + piece.x * sheetScale, y + piece.y * sheetScale];
          const [w, h] = [piece.length * sheetScale, piece.width * sheetScale];
          pdf.rect(x, top, w, h);
          if (Math.min(w, h) > 3)
            pdf.text([piece.name, `${piece.length} × ${piece.width}`], x + w / 2, top + h / 2 - 1, {
              align: 'center',
              baseline: 'middle',
            });
        }
        pdf.setDrawColor(220, 60, 60).setLineWidth(0.15);
        for (const cut of cuts) {
          pdf.line(
            PAGE.margin + cut.x1 * sheetScale,
            y + cut.y1 * sheetScale,
            PAGE.margin + cut.x2 * sheetScale,
            y + cut.y2 * sheetScale,
          );
        }
        pdf.setDrawColor(0).setLineWidth(0.2).setFontSize(10);
        y += height + 3;
      }
    }
  }

  heading(t('estimates.fasteners'));
  if (!estimates.fasteners.length) paragraph(t('estimates.noFastener'));
  for (const [fastener, quantity] of estimates.fasteners) {
    ensure(LINE);
    pdf.text(fastenerLabel(fastener), PAGE.margin, y);
    pdf.text(`× ${quantity}`, PAGE.margin + 70, y);
    y += LINE;
  }

  pdf.addPage();
  y = PAGE.margin;
  pdf
    .setFont('helvetica', 'bold')
    .setFontSize(16)
    .text(t('manual.title'), PAGE.margin, y + 2);
  y += LINE;
  const renderer = new StepRenderer(project, ...IMAGE.pixels);
  try {
    buildManual(project).forEach((step, i) => {
      heading(`${i + 1}. ${step.title}`);
      if (step.view) {
        ensure(IMAGE.height + LINE + 2);
        const image = renderer.render(step.view === 'all' ? undefined : step.view, 'jpeg');
        pdf.addImage(image, 'JPEG', PAGE.margin, y, IMAGE.width, IMAGE.height);
        y += IMAGE.height + LINE + 2;
      }
      for (const drawing of step.drawings ?? []) {
        const height = Math.max(1, drawing.width * scale);
        ensure(height + LINE);
        drawBoard(pdf, PAGE.margin, y - 3, drawing, scale);
        pdf.text(`${drawing.label} · ${drawing.length} × ${drawing.width}`, PAGE.margin + DRAWING_MAX + 6, y);
        y += Math.max(height, LINE) + 3;
      }
      for (const block of step.blocks) {
        if (block.heading) {
          ensure(LINE);
          pdf.setFont('helvetica', 'bold').text(block.heading, PAGE.margin, y);
          pdf.setFont('helvetica', 'normal');
          y += LINE;
        }
        for (const line of block.lines) paragraph(`• ${line}`);
        y += 2;
      }
    });
  } finally {
    renderer.dispose();
  }
  downloadBlob(pdf.output('blob'), `${BASE_NAME}-report.pdf`);
}

const csvCell = (value: string | number) => `"${String(value).replaceAll('"', '""')}"`;

/** Cut list as CSV, for a spreadsheet or a cutting optimiser. */
export function exportCutListCsv(store: Store): void {
  const project = store.state;
  const { cutList } = computeEstimates(project, detectJoints(project));
  const rows = [t('report.csvHeader', { returnObjects: true }) as string[]];
  for (const { template, items } of cutList) {
    for (const item of items) {
      rows.push([
        templateName(template),
        materialName(template),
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
