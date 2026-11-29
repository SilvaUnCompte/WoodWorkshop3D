import type { Fastener } from '../model/joints';
import type { BoardTemplate, FastenerKind } from '../model/types';
import { t } from '.';

/** Standard templates store a material key, translated here; custom ones keep the user's name. */
export const templateName = (template: BoardTemplate): string =>
  template.builtin ? t(`material.${template.material}`) : template.name;

export const materialName = (template: BoardTemplate): string =>
  template.builtin ? t(`material.${template.material}`) : template.material;

export const templateLabel = (template: BoardTemplate): string =>
  `${templateName(template)} ${template.thickness} mm`;

export const kindLabel = (kind: FastenerKind): string => t(`joints.kinds.${kind}`);

export const fastenerLabel = (fastener: Fastener): string =>
  t(`fasteners.${fastener.kind}`, { size: fastener.size });

export const boardsCount = (count: number): string => t('units.boards', { count });
