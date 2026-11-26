import type {PrimitiveCatalog} from './sequence-types.ts';

/** The 18 primitive families of the 3×3×3 in table order; a move's `family` indexes this tuple. */
export const CUBE_3X3_FAMILIES = [
  'U', 'R', 'F', 'D', 'L', 'B', 'Uw', 'Rw', 'Fw', 'Dw', 'Lw', 'Bw', 'M', 'E', 'S', 'x', 'y', 'z',
] as const;

/** Notation aliases accepted by the 3×3×3: the families plus lowercase wide-turn aliases `u r f d l b`. */
export const CUBE_3X3_CATALOG: PrimitiveCatalog = (() => {
  const aliases: Record<string, number> = {};
  CUBE_3X3_FAMILIES.forEach((name, id) => {
    aliases[name] = id;
    if (name.length === 2 && name.endsWith('w')) aliases[name[0]!.toLowerCase()] = id;
  });
  return Object.freeze(aliases);
})();
