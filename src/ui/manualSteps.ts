import { t } from '../i18n';
import { fastenerLabel, templateLabel } from '../i18n/labels';
import { findTemplate } from '../model/boards';
import { computeEstimates, cutSizes } from '../model/estimates';
import { detectJoints, type Joint } from '../model/joints';
import { assemblyOrder, fastenerLayout, MOUNTED_LAST } from '../model/manual';
import type { Cutout, FastenerKind, Project } from '../model/types';
import type { StepView } from '../scene/StepRenderer';
import { formatArea } from '../utils/format';

export interface ManualBlock {
  heading?: string;
  lines: string[];
}

export interface ManualStep {
  title: string;
  blocks: ManualBlock[];
  /** 3D view of the step; undefined for steps without a picture. */
  view?: StepView | 'all';
  /** Board drawings shown instead of a 3D view (cutting step). */
  drawings?: { label: string; length: number; width: number; cutouts: Cutout[] }[];
}

const TOOLS_BY_KIND: Partial<Record<FastenerKind, string>> = {
  pocket: 'pocketJig',
  dowel: 'dowelJig',
  biscuit: 'biscuitJoiner',
  slide: 'router',
  hinge: 'forstner',
};

function tools(joints: Joint[]): string[] {
  const kinds = new Set(joints.map((j) => j.kind));
  const needed = ['saw', 'drill', ...[...kinds].flatMap((k) => TOOLS_BY_KIND[k] ?? []), 'clamps', 'sander'];
  return [...new Set(needed)].map((tool) => t(`manual.tools.${tool}`));
}

function machiningLine(joint: Joint): string | undefined {
  const { through, into, count, slide } = joint;
  const names = { a: through.name, b: into.name, through: through.name, into: into.name, count };
  switch (joint.kind) {
    case 'slide':
      return t('manual.machining.slide', { ...names, width: slide!.width, depth: slide!.depth });
    case 'hinge':
      return t('manual.machining.hinge', { count, door: through.name });
    case 'pocket':
      return t('manual.machining.pocket', { count, board: into.name });
    case 'dowel':
    case 'biscuit':
    case 'camLock':
    case 'shelfPin':
    case 'drawerRunner':
      return t(`manual.machining.${joint.kind}`, names);
    default:
      return undefined;
  }
}

function assemblyLine(joint: Joint): string {
  const { through, into } = joint;
  const fastener = joint.fastener
    ? t('manual.assembly.count', { count: joint.count, name: fastenerLabel(joint.fastener) })
    : '';
  const names = { a: through.name, b: into.name, through: through.name, into: into.name, fastener };
  if (joint.kind === 'glue') return t('manual.assembly.glue', names);
  if (joint.kind === 'slide') return t('manual.assembly.slide', names);
  if (MOUNTED_LAST.includes(joint.kind)) return t('manual.assembly.removable', names);
  return t('manual.assembly.fixed', names);
}

/** Where to mark the fasteners, measured from the left, bottom or front edge of the board. */
function layoutLine(project: Project, joint: Joint): string[] {
  const layout = fastenerLayout(project, joint);
  if (!layout) return [];
  const common = {
    board: layout.board.name,
    line: layout.line,
    lineEdge: t(`manual.edges.${layout.lineAxis}`),
    alongEdge: t(`manual.edges.${layout.along}`),
  };
  return layout.positions.length
    ? [t('manual.assembly.positions', { ...common, positions: layout.positions.join(', ') })]
    : [t('manual.assembly.runnerLine', common)];
}

/** Every step of the build manual: material, cutting, machining, assembly one board at a time, finish. */
export function buildManual(project: Project): ManualStep[] {
  if (!project.boards.length) return [];
  const joints = detectJoints(project);
  const estimates = computeEstimates(project, joints);
  const sizes = cutSizes(project, joints);
  const steps: ManualStep[] = [];

  steps.push({
    title: t('manual.materials.title'),
    view: 'all',
    blocks: [
      {
        heading: t('manual.materials.boards'),
        lines: estimates.cutList.map((g) => `${templateLabel(g.template)} · ${formatArea(g.area)}`),
      },
      {
        heading: t('manual.materials.fasteners'),
        lines: estimates.fasteners.length
          ? estimates.fasteners.map(([f, n]) =>
              t('manual.assembly.count', { count: n, name: fastenerLabel(f) }),
            )
          : [t('estimates.noFastener')],
      },
      { heading: t('manual.materials.tools'), lines: tools(joints) },
    ],
  });

  steps.push({
    title: t('manual.cut.title'),
    blocks: [
      { lines: [t('manual.cut.intro')] },
      {
        lines: project.boards.map((board) => {
          const { length, width } = sizes.get(board.id)!;
          const template = findTemplate(project, board.templateId)!;
          return t('manual.cut.line', { name: board.name, length, width, template: templateLabel(template) });
        }),
      },
    ],
    drawings: project.boards.map((board) => ({ label: board.name, ...sizes.get(board.id)! })),
  });

  const machining = joints.map(machiningLine).filter((line) => line !== undefined);
  if (machining.length) {
    steps.push({
      title: t('manual.machining.title'),
      blocks: [{ lines: [t('manual.machining.intro')] }, { lines: machining }],
    });
  }

  const visible = new Set<string>();
  assemblyOrder(project, joints).forEach(({ board, joints: stepJoints }, index) => {
    visible.add(board.id);
    const lines = stepJoints.flatMap((joint) => [assemblyLine(joint), ...layoutLine(project, joint)]);
    if (stepJoints.some((j) => j.kind === 'screw')) lines.push(t('manual.assembly.predrill'));
    const first = index === 0;
    steps.push({
      title: t(first ? 'manual.assembly.firstTitle' : 'manual.assembly.title', { board: board.name }),
      blocks: [
        {
          lines: first
            ? [t('manual.assembly.first', { board: board.name })]
            : lines.length
              ? lines
              : [t('manual.assembly.loose', { board: board.name })],
        },
      ],
      view: {
        visible: new Set(visible),
        highlighted: [board.id],
        contacts: stepJoints.map((j) => j.contact),
      },
    });
  });

  steps.push({
    title: t('manual.finish.title'),
    view: 'all',
    blocks: [
      {
        lines: [t('manual.finish.sand'), t('manual.finish.paint', { area: formatArea(estimates.paintArea) })],
      },
    ],
  });
  return steps;
}
