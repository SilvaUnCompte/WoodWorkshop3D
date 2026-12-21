import { z } from 'zod';
import { DEFAULT_KERF } from './defaults';
import { FIXED_KINDS, REMOVABLE_KINDS, type Project } from './types';

const positive = z.number().positive();
const axis = z.enum(['x', 'y', 'z']);
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const face = z.templateLiteral([z.enum(['thickness', 'length', 'width']), z.enum(['+', '-'])]);
const surface = z.object({ texture: z.string(), color });
/** A bare colour is a varnish: the first saves had no finish. */
const coat = z.union([
  z.object({ color, finish: z.enum(['paint', 'varnish']) }),
  color.transform((c) => ({ color: c, finish: 'varnish' as const })),
]);
const paint = z
  .object({
    coat: coat.optional(),
    color: coat.optional(),
    faces: z.partialRecord(face, coat.nullable()).optional(),
  })
  .transform(({ coat, color, faces }) => ({ coat: coat ?? color, faces }));

const templateSchema = z.object({
  id: z.string(),
  name: z.string(),
  material: z.string(),
  thickness: positive,
  enabled: z.boolean(),
  builtin: z.boolean(),
  price: z.number().nonnegative().optional(),
  sheet: z.object({ length: positive, width: positive }).optional(),
  grain: z.boolean().optional(),
});

const boardSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    templateId: z.string(),
    length: positive,
    width: positive,
    origin: z.object({ x: z.number(), y: z.number(), z: z.number() }),
    thicknessAxis: axis,
    lengthAxis: axis,
    cutouts: z.array(z.array(z.array(z.tuple([z.number(), z.number()])))).default([]),
    groupId: z.string().optional(),
    hidden: z.boolean().optional(),
    paint: paint.optional(),
  })
  .refine((board) => board.thicknessAxis !== board.lengthAxis, 'Thickness and length axes must differ');

export const projectSchema = z
  .object({
    schemaVersion: z.number().int(),
    templates: z.array(templateSchema),
    boards: z.array(boardSchema),
    groups: z
      .array(
        z.object({
          id: z.string(),
          name: z.string(),
          parentId: z.string().optional(),
          hidden: z.boolean().optional(),
        }),
      )
      .default([]),
    joints: z
      .array(
        z.object({
          key: z.string(),
          kind: z.enum([...FIXED_KINDS, ...REMOVABLE_KINDS]).optional(),
          count: z.number().int().nonnegative().optional(),
          reversed: z.boolean().optional(),
        }),
      )
      .default([]),
    kerf: z.number().nonnegative().default(DEFAULT_KERF),
    room: z
      .object({ floor: surface, walls: surface, turns: z.number().int().min(0).max(3).optional() })
      .optional(),
  })
  .refine(
    (project) => project.boards.every((b) => project.templates.some((t) => t.id === b.templateId)),
    'Every board must use an existing template',
  )
  .refine((project) => {
    const ids = new Set(project.groups.map((g) => g.id));
    const known = (id?: string) => id === undefined || ids.has(id);
    return project.boards.every((b) => known(b.groupId)) && project.groups.every((g) => known(g.parentId));
  }, 'Every board and group must be in an existing group') satisfies z.ZodType<Project>;

export function parseProject(data: unknown): Project {
  return projectSchema.parse(data);
}
