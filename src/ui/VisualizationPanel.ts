import type { PaintCommands } from '../editing/paint';
import { t } from '../i18n';
import { DEFAULT_ROOM, FLOOR_TEXTURES, WALL_TEXTURES } from '../model/defaults';
import { VISUAL_TOOLS, type EditorFields, type EditorState, type VisualTool } from '../model/EditorState';
import type { Store } from '../model/Store';
import type { Finish, RoomPart } from '../model/types';
import { texturePreview } from '../scene/textures';
import { el } from '../utils/dom';
import { icon } from './icons';
import { recentColors, rememberColor } from './recentColors';

const FINISHES: Finish[] = ['paint', 'varnish'];
const SWATCHES = [
  '#ffffff',
  '#e8e4dc',
  '#8c8c8c',
  '#2b2b2b',
  '#3d6f8e',
  '#5b7f5a',
  '#a8423a',
  '#e0b84a',
  '#6b4a2f',
];
const ROOM_PARTS: Record<
  Extract<VisualTool, 'floor' | 'walls'>,
  { part: RoomPart; textures: readonly string[] }
> = {
  floor: { part: 'floor', textures: FLOOR_TEXTURES },
  walls: { part: 'walls', textures: WALL_TEXTURES },
};

function swatch(className: string, title: string, active: boolean, onclick: () => void, color?: string) {
  const button = el('button', { className: `swatch ${className} ${active ? 'active' : ''}`, title, onclick });
  if (color) button.style.background = color;
  return button;
}

/**
 * Preset colours, then a rainbow swatch opening the colour picker and the last colours picked with it.
 * With `onNatural`, a first swatch removes the colour.
 * The picker commits on `change` (picker closed), not on every move in it.
 */
function colorChooser(
  value: string | undefined,
  onPick: (color: string) => void,
  onNatural?: () => void,
): HTMLElement {
  const picker = el('input', { type: 'color', value: value ?? SWATCHES[0] });
  picker.addEventListener('change', () => {
    rememberColor(picker.value);
    onPick(picker.value);
  });
  const presetSwatch = (color: string) => swatch('', color, color === value, () => onPick(color), color);
  return el(
    'div',
    { className: 'swatches' },
    onNatural && swatch('natural', t('visualization.natural'), value === undefined, onNatural),
    ...SWATCHES.map(presetSwatch),
    el('label', { className: 'swatch rainbow', title: t('visualization.customColor') }, picker),
    ...recentColors().map(presetSwatch),
  );
}

const section = (title: string, ...children: Node[]) =>
  el('div', { className: 'visual-section' }, el('h3', { textContent: title }), ...children);

/** Right panel of the Visualization tab: paint tools, floor and walls. */
export function createVisualizationPanel(
  store: Store,
  editor: EditorState,
  paint: PaintCommands,
): HTMLElement {
  const toolButtons = VISUAL_TOOLS.map((tool) =>
    el(
      'button',
      {
        className: 'tool-button visual-tool',
        title: t(`visualization.toolTitles.${tool}`),
        onclick: () => editor.set({ visualTool: tool }),
      },
      icon(tool, 18),
      el('span', { textContent: t(`visualization.tools.${tool}`) }),
    ),
  );
  const options = el('div', { className: 'visual-options' });

  const paintOptions = (tool: 'bucket' | 'drop') => [
    el('p', { className: 'panel-hint', textContent: t(`visualization.hints.${tool}`) }),
    section(
      t('visualization.finish'),
      el(
        'div',
        { className: 'segmented finish-switch' },
        ...FINISHES.map((finish) =>
          el('button', {
            className: finish === editor.state.paintFinish ? 'active' : '',
            textContent: t(`visualization.finishes.${finish}`),
            title: t(`visualization.finishTitles.${finish}`),
            onclick: () => editor.set({ paintFinish: finish }),
          }),
        ),
      ),
    ),
    section(
      t('visualization.color'),
      colorChooser(
        editor.state.paintColor,
        (paintColor) => editor.set({ paintColor }),
        () => editor.set({ paintColor: undefined }),
      ),
    ),
  ];

  const roomOptions = (tool: 'floor' | 'walls') => {
    const { part, textures } = ROOM_PARTS[tool];
    const surface = (store.state.room ?? DEFAULT_ROOM)[part];
    const choices = textures.map((texture) => {
      const preview = el('span', { className: 'texture-preview' });
      const image = texturePreview(texture);
      if (image) preview.style.backgroundImage = `url(${image})`;
      return el(
        'button',
        {
          className: `texture-choice ${texture === surface.texture ? 'active' : ''}`,
          onclick: () => paint.setSurface(part, { texture }),
        },
        preview,
        el('span', { textContent: t(`visualization.textures.${texture}`) }),
      );
    });
    return [
      section(t('visualization.texture'), el('div', { className: 'texture-grid' }, ...choices)),
      section(
        t('visualization.color'),
        colorChooser(surface.color, (color) => paint.setSurface(part, { color })),
      ),
    ];
  };

  const render = () => {
    const tool = editor.state.visualTool;
    toolButtons.forEach((button, i) => button.classList.toggle('active', VISUAL_TOOLS[i] === tool));
    options.replaceChildren(
      ...(tool === 'bucket' || tool === 'drop' ? paintOptions(tool) : roomOptions(tool)),
    );
  };
  const shownFields = ({ visualTool, paintColor, paintFinish }: EditorFields) =>
    [visualTool, paintColor, paintFinish].join();
  let shown = shownFields(editor.state);
  editor.onChange((state) => {
    if (shownFields(state) === shown) return;
    shown = shownFields(state);
    render();
  });
  store.onChange(render);
  render();

  return el(
    'aside',
    { className: 'side-panel visual-panel' },
    el('header', {}, el('h2', { textContent: t('visualization.title') })),
    el('div', { className: 'visual-tools' }, ...toolButtons),
    options,
  );
}

/** Bottom left of the Visualization tab: turns the furniture a quarter turn either way, the room staying put. */
export function createTurnButtons(paint: PaintCommands): HTMLElement {
  const button = (text: string, direction: 1 | -1) =>
    el('button', {
      className: 'tool-button',
      textContent: text,
      title: t(direction > 0 ? 'visualization.turnLeft' : 'visualization.turnRight'),
      onclick: () => paint.turnFurniture(direction),
    });
  return el('div', { className: 'turn-buttons' }, button('↺ 90°', 1), button('↻ 90°', -1));
}
