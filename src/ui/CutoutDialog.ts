import { t } from '../i18n';
import { widthAxis } from '../model/boards';
import { addShape, capsule, cutoutAt, distance, eraseShape } from '../model/cutouts';
import { History } from '../model/History';
import type { Board, Cutout, Point2 } from '../model/types';
import { el } from '../utils/dom';
import { TOOL_ICONS, TOOL_PICTURES, TOOLS, type Tool } from './cutoutIllustrations';
import { openOverlay } from './overlay';

/** Screen distances, in CSS pixels. */
const MARGIN = 48;
const CLOSE_DISTANCE = 10;
const MIN_STEP = 3;
const ERASER_RADIUS = 18;
/** Grid (mm) the geometric tools snap to, unless Alt is held. */
const SNAP = 5;
const SHAPE_TOOLS: Tool[] = ['rectangle', 'circle'];

const snap = (point: Point2, free: boolean): Point2 =>
  free ? point : [Math.round(point[0] / SNAP) * SNAP, Math.round(point[1] / SNAP) * SNAP];

/** Rectangle from two corners, or circle from its centre and a point of its outline. */
function shapeFrom(tool: Tool, start: Point2, end: Point2): Point2[] {
  if (tool === 'circle') return capsule(start, start, distance(start, end));
  return [start, [end[0], start[1]], end, [start[0], end[1]]];
}

const round = (value: number) => Math.round(value * 10) / 10;

function cssColor(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** Board seen from above (or from the front when standing), with tools to draw holes in it. */
export function openCutoutDialog(board: Board, onValidate: (cutouts: Cutout[]) => void): void {
  const colors = {
    bg: cssColor('--bg'),
    board: cssColor('--surface-raised'),
    line: cssColor('--line-strong'),
    accent: cssColor('--accent'),
    danger: cssColor('--danger'),
    muted: cssColor('--muted'),
  };
  const history = new History<Cutout[]>();
  let cutouts = structuredClone(board.cutouts);
  let tool: Tool = 'free';
  /** Shape being drawn with a pencil. */
  let points: Point2[] = [];
  let pointer: Point2 | undefined;
  let pressed = false;
  /** Anchor of the rectangle or circle being dragged. */
  let anchor: Point2 | undefined;
  let scale = 1;
  let offset: Point2 = [0, 0];

  const canvas = el('canvas', { className: 'cutout-canvas' });
  const context = canvas.getContext('2d')!;
  const hint = el('span', { className: 'muted cutout-hint' });
  const undoButton = el('button', {
    className: 'tool-button',
    textContent: t('cutout.undo'),
    title: t('cutout.undoTitle'),
    onclick: () => undo(),
  });
  const redoButton = el('button', {
    className: 'tool-button',
    textContent: t('cutout.redo'),
    title: t('cutout.redoTitle'),
    onclick: () => redo(),
  });
  const toolButtons = TOOLS.map((name, i) => {
    const button = el(
      'button',
      { className: 'cutout-tool', onclick: () => selectTool(name) },
      el('span', { className: 'cutout-icon', innerHTML: TOOL_ICONS[name] }),
      el(
        'div',
        { className: 'cutout-tip' },
        el('div', { className: 'cutout-tip-picture', innerHTML: TOOL_PICTURES[name] }),
        el('strong', { textContent: `${t(`cutout.tools.${name}.name`)} (${i + 1})` }),
        el('p', { textContent: t(`cutout.tools.${name}.help`) }),
      ),
    );
    button.setAttribute('aria-label', t(`cutout.tools.${name}.name`));
    return button;
  });
  const area = el('div', { className: 'cutout-area' }, canvas);
  const dialog = el(
    'div',
    { className: 'dialog cutout-dialog' },
    el(
      'header',
      {},
      el('h1', { textContent: t('cutout.title', { name: board.name }) }),
      undoButton,
      redoButton,
    ),
    el('div', { className: 'cutout-body' }, el('div', { className: 'cutout-tools' }, ...toolButtons), area),
    el(
      'footer',
      {},
      hint,
      el('button', { className: 'tool-button', textContent: t('cutout.cancel'), onclick: () => close() }),
      el('button', {
        className: 'tool-button primary',
        textContent: t('cutout.validate'),
        onclick: () => {
          onValidate(cutouts);
          close();
        },
      }),
    ),
  );

  // A standing board is drawn as seen from the front: its width goes up.
  const upwards = widthAxis(board) === 'y';
  const flipV = (v: number) => (upwards ? board.width - v : v);
  const toScreen = ([u, v]: Point2): Point2 => [offset[0] + u * scale, offset[1] + flipV(v) * scale];
  const toBoard = (event: PointerEvent): Point2 => [
    (event.offsetX - offset[0]) / scale,
    flipV((event.offsetY - offset[1]) / scale),
  ];
  const screenDistance = (a: Point2, b: Point2) => distance(a, b) * scale;

  const commit = (next: Cutout[]) => {
    history.push(cutouts);
    cutouts = next;
  };
  const undo = () => {
    const previous = history.undo(cutouts);
    if (previous) cutouts = previous;
    points = [];
    draw();
  };
  const redo = () => {
    const next = history.redo(cutouts);
    if (next) cutouts = next;
    draw();
  };
  const closeShape = () => {
    if (points.length > 2) commit(addShape(board, cutouts, points));
    points = [];
    draw();
  };
  const selectTool = (name: Tool) => {
    tool = name;
    points = [];
    toolButtons.forEach((button, i) => button.classList.toggle('active', TOOLS[i] === name));
    hint.textContent = t(`cutout.tools.${name}.help`);
    canvas.dataset.tool = name;
    draw();
  };

  const tracePath = (ring: Point2[], closed = true) => {
    ring.forEach((p, i) => {
      const [x, y] = toScreen(p);
      if (i) context.lineTo(x, y);
      else context.moveTo(x, y);
    });
    if (closed) context.closePath();
  };
  const fillCutout = (cutout: Cutout, fill: string, stroke: string) => {
    context.beginPath();
    cutout.forEach((ring) => tracePath(ring));
    context.fillStyle = fill;
    context.fill('evenodd');
    context.strokeStyle = stroke;
    context.stroke();
  };

  function draw() {
    const { width, height } = canvas;
    const ratio = devicePixelRatio;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    context.lineWidth = 1.5;
    context.font = '12px ' + cssColor('--mono');

    const corners: Point2[] = [
      [0, 0],
      [board.length, 0],
      [board.length, board.width],
      [0, board.width],
    ];
    context.beginPath();
    tracePath(corners);
    context.fillStyle = colors.board;
    context.fill();
    context.strokeStyle = colors.line;
    context.stroke();
    const [left, top] = offset;
    const [right, bottom] = [left + board.length * scale, top + board.width * scale];
    context.fillStyle = colors.muted;
    context.textAlign = 'center';
    context.fillText(`${board.length} mm`, (left + right) / 2, top - 12);
    context.save();
    context.translate(left - 12, (top + bottom) / 2);
    context.rotate(-Math.PI / 2);
    context.fillText(`${board.width} mm`, 0, 0);
    context.restore();

    const target = tool === 'superEraser' && pointer ? cutoutAt(cutouts, pointer) : -1;
    cutouts.forEach((cutout, i) =>
      fillCutout(
        cutout,
        i === target ? colors.danger + '55' : colors.bg,
        i === target ? colors.danger : colors.accent,
      ),
    );

    if (anchor && pointer) {
      context.beginPath();
      tracePath(points);
      context.strokeStyle = colors.accent;
      context.stroke();
      const [x, y] = toScreen(pointer);
      // Position as seen on screen: from the top left corner.
      const [a, b] = [anchor, pointer].map(([u, v]): Point2 => [u, flipV(v)]);
      const label =
        tool === 'circle'
          ? `Ø ${round(2 * distance(a, b))} · ${round(a[0])}, ${round(a[1])}`
          : `${round(Math.abs(b[0] - a[0]))} × ${round(Math.abs(b[1] - a[1]))} · ` +
            `${round(Math.min(a[0], b[0]))}, ${round(Math.min(a[1], b[1]))}`;
      context.fillStyle = colors.accent;
      context.textAlign = 'left';
      context.fillText(label, x + 12, y - 10);
    } else if (points.length) {
      context.beginPath();
      tracePath(tool === 'polygon' && pointer ? [...points, pointer] : points, false);
      context.strokeStyle = colors.accent;
      context.stroke();
      // Straight line closing the shape.
      context.setLineDash([5, 5]);
      context.beginPath();
      tracePath([points.at(-1)!, points[0]], false);
      context.stroke();
      context.setLineDash([]);
      if (tool === 'polygon') {
        context.fillStyle = colors.accent;
        for (const p of points) {
          const [x, y] = toScreen(p);
          context.beginPath();
          context.arc(x, y, 3, 0, Math.PI * 2);
          context.fill();
        }
        if (pointer && points.length > 2 && screenDistance(pointer, points[0]) < CLOSE_DISTANCE) {
          const [x, y] = toScreen(points[0]);
          context.beginPath();
          context.arc(x, y, CLOSE_DISTANCE, 0, Math.PI * 2);
          context.stroke();
        }
      }
    }
    if (tool === 'eraser' && pointer) {
      const [x, y] = toScreen(pointer);
      context.beginPath();
      context.arc(x, y, ERASER_RADIUS, 0, Math.PI * 2);
      context.strokeStyle = colors.danger;
      context.stroke();
    }
    undoButton.disabled = !history.canUndo;
    redoButton.disabled = !history.canRedo;
  }

  const resize = () => {
    const { clientWidth: width, clientHeight: height } = area;
    canvas.width = width * devicePixelRatio;
    canvas.height = height * devicePixelRatio;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    scale = Math.min((width - 2 * MARGIN) / board.length, (height - 2 * MARGIN) / board.width);
    offset = [(width - board.length * scale) / 2, (height - board.width * scale) / 2];
    draw();
  };

  const erase = (from: Point2, to: Point2) => {
    cutouts = eraseShape(cutouts, capsule(from, to, ERASER_RADIUS / scale));
  };

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    const point = tool === 'free' ? toBoard(event) : snap(toBoard(event), event.altKey);
    pressed = true;
    canvas.setPointerCapture(event.pointerId);
    if (tool === 'free') points = [point];
    else if (SHAPE_TOOLS.includes(tool)) {
      anchor = point;
      points = [];
    } else if (tool === 'polygon') {
      if (points.length > 2 && screenDistance(point, points[0]) < CLOSE_DISTANCE) closeShape();
      else points.push(point);
    } else if (tool === 'eraser') {
      // One undo step for the whole stroke.
      history.push(cutouts);
      erase(point, point);
    } else {
      const index = cutoutAt(cutouts, point);
      if (index >= 0) commit(cutouts.filter((_, i) => i !== index));
    }
    pointer = point;
    draw();
  });
  canvas.addEventListener('pointermove', (event) => {
    const point = tool === 'free' ? toBoard(event) : snap(toBoard(event), event.altKey);
    if (anchor) {
      points = shapeFrom(tool, anchor, point);
    } else if (pressed && tool === 'free') {
      if (screenDistance(point, points.at(-1)!) >= MIN_STEP) points.push(point);
    } else if (pressed && tool === 'eraser' && pointer) {
      erase(pointer, point);
    }
    pointer = point;
    draw();
  });
  canvas.addEventListener('pointerup', () => {
    if (pressed && (tool === 'free' || anchor)) closeShape();
    pressed = false;
    anchor = undefined;
  });
  canvas.addEventListener('pointerleave', () => {
    pointer = undefined;
    draw();
  });

  const observer = new ResizeObserver(resize);
  const close = openOverlay(
    dialog,
    (event) => {
      const key = event.key.toLowerCase();
      const ctrl = event.ctrlKey || event.metaKey;
      const toolIndex = Number(event.key) - 1;
      if (ctrl && key === 'z') {
        if (event.shiftKey) redo();
        else undo();
      } else if (ctrl && key === 'y') redo();
      else if (key === 'enter' && tool === 'polygon' && points.length > 2) closeShape();
      else if (key === 'backspace' && tool === 'polygon') {
        points.pop();
        draw();
      } else if (key === 'escape') {
        if (points.length) {
          points = [];
          draw();
        } else close();
      } else if (!ctrl && toolIndex >= 0 && toolIndex < TOOLS.length) selectTool(TOOLS[toolIndex]);
      else return;
      event.preventDefault();
    },
    () => observer.disconnect(),
  );
  observer.observe(area);
  selectTool('free');
}
