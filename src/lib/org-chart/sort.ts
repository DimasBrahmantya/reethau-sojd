import { parseGradeNumber } from "./layout";

export interface HierarchySortablePosition {
  id: string;
  parent_position_id: string | null;
  grade?: string | null;
  sort_order?: number | null;
  name: string;
}

/**
 * Sorts positions from highest to lowest in the organizational hierarchy:
 * 1. Tree depth from root ascending (0 = President Director, 1 = Director, 2 = Head, ...)
 * 2. Numeric grade descending (Grade 5 > Grade 4 > ... > Grade 1)
 * 3. sort_order ascending
 * 4. Position name ascending
 */
export function sortPositionsByHierarchy<T extends HierarchySortablePosition>(
  positions: T[]
): T[] {
  const byId = new Map(positions.map((p) => [p.id, p]));
  const depthCache = new Map<string, number>();

  const getDepth = (id: string, stack = new Set<string>()): number => {
    const cached = depthCache.get(id);
    if (cached !== undefined) return cached;
    if (stack.has(id)) return 999; // cycle guard
    const node = byId.get(id);
    if (!node || !node.parent_position_id || !byId.has(node.parent_position_id)) {
      depthCache.set(id, 0);
      return 0;
    }
    stack.add(id);
    const d = 1 + getDepth(node.parent_position_id, stack);
    stack.delete(id);
    depthCache.set(id, d);
    return d;
  };

  for (const p of positions) {
    getDepth(p.id);
  }

  return [...positions].sort((a, b) => {
    const depthA = depthCache.get(a.id) ?? 999;
    const depthB = depthCache.get(b.id) ?? 999;
    if (depthA !== depthB) return depthA - depthB;

    const gradeA = parseGradeNumber(a.grade) ?? -1;
    const gradeB = parseGradeNumber(b.grade) ?? -1;
    if (gradeA !== gradeB) return gradeB - gradeA;

    const sortA = a.sort_order ?? 0;
    const sortB = b.sort_order ?? 0;
    if (sortA !== sortB) return sortA - sortB;

    return a.name.localeCompare(b.name, "id");
  });
}
