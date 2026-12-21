import './style.css';
import { setLanguage } from './i18n';
import { BoardCommands } from './editing/commands';
import { PaintCommands } from './editing/paint';
import { exportJson, importJson } from './io/projectFiles';
import { exportModel } from './io/modelExport';
import { exportCutListCsv, exportReport } from './io/report';
import { createProject } from './model/defaults';
import { EditorState, type Tab } from './model/EditorState';
import { nodeExists, scopedProject } from './model/groups';
import { enableAutosave, loadSavedProject, saveProject } from './model/persistence';
import { Store } from './model/Store';
import type { ViewPreset } from './scene/CameraRig';
import { Interaction } from './scene/Interaction';
import { JointPicking } from './scene/JointPicking';
import { SceneManager } from './scene/SceneManager';
import { VisualizationView } from './scene/VisualizationView';
import { createEditorPanel } from './ui/EditorPanel';
import { createControlsHint, createEditorToolbar } from './ui/EditorToolbar';
import { createIoBar } from './ui/IoBar';
import { createEstimatesPage } from './ui/EstimatesPage';
import { createIssueConsole } from './ui/IssueConsole';
import { createJointsPanel } from './ui/JointsPanel';
import { openManual } from './ui/ManualDialog';
import { createPreparationPage } from './ui/PreparationPage';
import { registerShortcuts } from './ui/shortcuts';
import { createTabBar } from './ui/TabBar';
import { createTurnButtons, createVisualizationPanel } from './ui/VisualizationPanel';
import { el } from './utils/dom';

const store = new Store(loadSavedProject() ?? createProject());
const editor = new EditorState();
enableAutosave(store);
const commands = new BoardCommands(store, editor);
const paint = new PaintCommands(store);
/** The boards of the groups picked in the Estimates tab: what the estimates and their exports cover. */
const estimatedProject = () => scopedProject(store.state, editor.state.estimateScope);

const app = document.querySelector<HTMLElement>('#app')!;
const viewport = el('div', { className: 'viewport' });
const scene = new SceneManager(viewport, {
  activate: (axis) => editor.set({ editingAxis: axis, editingSpacing: undefined }),
  activateSpacing: (index) => editor.set({ editingSpacing: index, editingAxis: undefined }),
  cancel: () => editor.set({ editingAxis: undefined, editingSpacing: undefined }),
  moveSelection(axis, delta) {
    editor.set({ editingSpacing: undefined, showSpacing: false });
    commands.moveBy(axis, delta);
  },
  commit(axis, value) {
    const side = editor.state.labelSides[axis] ?? 1;
    editor.set({ editingAxis: undefined });
    commands.resize(axis, value, side < 0);
  },
});
new Interaction(viewport, scene, store, editor);

const visualViewport = el('div', { className: 'viewport' });
const visualization = new VisualizationView(visualViewport, (boardId, face) => {
  const { visualTool, paintColor, paintFinish } = editor.state;
  const coat = paintColor ? { color: paintColor, finish: paintFinish } : undefined;
  if (visualTool === 'bucket') paint.paintBoard(boardId, coat);
  else if (visualTool === 'drop') paint.paintFace(boardId, face, coat);
});
new JointPicking(scene, editor);

const view = {
  setPreset: (preset: ViewPreset) => scene.setPreset(preset),
  fit: () => scene.fit(),
  pan: (dx: number, dy: number) => scene.rig.pan(dx, dy),
  screenAxis: (direction: 'right' | 'away') => scene.rig.screenAxis(direction),
  looksHorizontally: () => scene.rig.looksHorizontally(),
};
registerShortcuts(store, editor, commands, view);

app.append(
  createTabBar(editor, (language) => {
    saveProject(store.state);
    setLanguage(language);
  }),
  el(
    'div',
    { className: 'tab-content workspace' },
    viewport,
    el(
      'div',
      { className: 'only-editor' },
      createEditorToolbar(editor, view),
      createEditorPanel(store, editor, commands),
      el('div', { className: 'bottom-left' }, createIssueConsole(store, editor), createControlsHint()),
    ),
    el('div', { className: 'only-joints' }, createJointsPanel(store, editor)),
  ),
  el('div', { className: 'tab-content preparation-tab' }, createPreparationPage(store)),
  el(
    'div',
    { className: 'tab-content estimates-tab' },
    createEstimatesPage(store, editor, {
      exportCsv: () => exportCutListCsv(estimatedProject()),
      openManual: () => openManual(estimatedProject()),
    }),
  ),
  el(
    'div',
    { className: 'tab-content visualization-tab' },
    visualViewport,
    createVisualizationPanel(store, editor, paint),
    createTurnButtons(paint),
  ),
  createIoBar({
    importJson: () => void importJson(store),
    exportJson: () => exportJson(store),
    exportReport: () => void exportReport(estimatedProject()),
    exportModel: () => void exportModel(store.state),
  }),
);

store.onChange((project) => {
  // Undo can bring back a project where the selection no longer exists.
  const existing = editor.selectedIds.filter((id) => nodeExists(project, id));
  if (existing.length !== editor.selectedIds.length) editor.selectAll(existing);
  scene.setProject(project);
  visualization.setProject(project);
});

let previous = editor.state;
editor.onChange((state) => {
  app.dataset.tab = state.tab;
  scene.setEditor(state);
  visualViewport.dataset.tool = state.visualTool;
  visualization.setActive(state.tab === 'visualization');
  if (state.flat !== previous.flat) {
    scene.setPreset(state.flat ? 'top' : 'iso');
    scene.fit();
  }
  const inWorkspace = (tab: Tab) => tab === 'editor' || tab === 'joints';
  if (inWorkspace(state.tab) && state.tab !== previous.tab) scene.fit(false);
  if (state.selectedJoint && state.selectedJoint !== previous.selectedJoint)
    scene.focusJoint(state.selectedJoint);
  previous = state;
});

app.dataset.tab = editor.state.tab;
scene.setProject(store.state);
scene.setEditor(editor.state);
visualization.setProject(store.state);
visualViewport.dataset.tool = editor.state.visualTool;
// Start where the work is: the editor once the furniture has boards, the estimates on a phone.
const isPhone = matchMedia('(max-width: 700px)').matches;
if (store.state.boards.length) editor.set({ tab: isPhone ? 'estimates' : 'editor' });

if (import.meta.env.DEV) Object.assign(window, { store, editor, scene });
