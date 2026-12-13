import type { EditorState } from '../model/EditorState';
import { CLICK_TOLERANCE_PX } from './Interaction';
import type { SceneManager } from './SceneManager';

/** Joints tab: hovering near a joint on the model previews it, clicking selects it in the panel. */
export class JointPicking {
  private press?: { x: number; y: number };

  constructor(scene: SceneManager, editor: EditorState) {
    const active = (event: PointerEvent) =>
      event.target === scene.canvas && editor.state.tab === 'joints' && event.button === 0;
    scene.canvas.addEventListener('pointerdown', (event) => {
      this.press = active(event) ? { x: event.clientX, y: event.clientY } : undefined;
    });
    scene.canvas.addEventListener('pointerup', (event) => {
      const press = this.press;
      this.press = undefined;
      if (!press || !active(event)) return;
      if (Math.hypot(event.clientX - press.x, event.clientY - press.y) >= CLICK_TOLERANCE_PX) return;
      editor.set({ selectedJoint: scene.pickJoint(event.clientX, event.clientY) });
    });
    scene.canvas.addEventListener('pointermove', (event) => {
      if (editor.state.tab !== 'joints' || event.buttons) return;
      const hoveredJoint = scene.pickJoint(event.clientX, event.clientY);
      scene.canvas.style.cursor = hoveredJoint ? 'pointer' : '';
      editor.set({ hoveredJoint });
    });
    scene.canvas.addEventListener('pointerleave', () => {
      if (editor.state.tab === 'joints') editor.set({ hoveredJoint: undefined });
    });
  }
}
