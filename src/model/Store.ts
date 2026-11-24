import mitt from 'mitt';
import { History } from './History';
import type { Project } from './types';

type StoreEvents = { change: Project };

/** Single source of truth for the project data. Every mutation goes through `update`. */
export class Store {
  private project: Project;
  private readonly history = new History<Project>();
  private readonly emitter = mitt<StoreEvents>();
  private transactionOpen = false;

  constructor(initial: Project) {
    this.project = initial;
  }

  get state(): Readonly<Project> {
    return this.project;
  }

  onChange(handler: (project: Project) => void): void {
    this.emitter.on('change', handler);
  }

  /** Applies a mutation. Inside a transaction, only the state before the transaction is recorded. */
  update(recipe: (draft: Project) => void): void {
    if (!this.transactionOpen) this.history.push(structuredClone(this.project));
    recipe(this.project);
    this.emit();
  }

  /** Groups several updates (e.g. a drag) into a single undo step. */
  beginTransaction(): void {
    if (this.transactionOpen) return;
    this.history.push(structuredClone(this.project));
    this.transactionOpen = true;
  }

  endTransaction(): void {
    this.transactionOpen = false;
  }

  /** Replaces the whole project (import), as an undoable step. */
  replace(project: Project): void {
    this.history.push(structuredClone(this.project));
    this.project = project;
    this.emit();
  }

  undo(): void {
    this.restore(this.history.undo(structuredClone(this.project)));
  }

  redo(): void {
    this.restore(this.history.redo(structuredClone(this.project)));
  }

  private restore(snapshot: Project | undefined): void {
    if (!snapshot) return;
    this.project = snapshot;
    this.emit();
  }

  private emit(): void {
    this.emitter.emit('change', this.project);
  }
}
