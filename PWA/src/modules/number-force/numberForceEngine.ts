export type NumberForceRevealMethod = 'magic-square' | 'number-reveal';
export type NumberForceGridStyle = 'slate' | 'chalk';

export interface MagicHighlightGroup {
  readonly id: string;
  readonly label: string;
  readonly cells: ReadonlyArray<readonly [number, number]>;
}

const BASE_SQUARE: readonly (readonly number[])[] = [
  [1, 14, 15, 4],
  [12, 7, 6, 9],
  [8, 11, 10, 5],
  [13, 2, 3, 16],
];

// Transversal hitting all 4 rows, 4 cols, both diagonals, corners, center, and all 4 quadrants once
const TRANSVERSAL_OFFSETS: ReadonlySet<string> = new Set([
  '0,0',
  '1,2',
  '2,3',
  '3,1',
]);

export const MAGIC_HIGHLIGHT_GROUPS: readonly MagicHighlightGroup[] = [
  { id: 'row-0', label: 'Row 1', cells: [[0, 0], [0, 1], [0, 2], [0, 3]] },
  { id: 'row-1', label: 'Row 2', cells: [[1, 0], [1, 1], [1, 2], [1, 3]] },
  { id: 'row-2', label: 'Row 3', cells: [[2, 0], [2, 1], [2, 2], [2, 3]] },
  { id: 'row-3', label: 'Row 4', cells: [[3, 0], [3, 1], [3, 2], [3, 3]] },
  { id: 'col-0', label: 'Column 1', cells: [[0, 0], [1, 0], [2, 0], [3, 0]] },
  { id: 'col-1', label: 'Column 2', cells: [[0, 1], [1, 1], [2, 1], [3, 1]] },
  { id: 'col-2', label: 'Column 3', cells: [[0, 2], [1, 2], [2, 2], [3, 2]] },
  { id: 'col-3', label: 'Column 4', cells: [[0, 3], [1, 3], [2, 3], [3, 3]] },
  { id: 'diag-main', label: 'Main Diagonal', cells: [[0, 0], [1, 1], [2, 2], [3, 3]] },
  { id: 'diag-anti', label: 'Anti-Diagonal', cells: [[0, 3], [1, 2], [2, 1], [3, 0]] },
  { id: 'corners', label: 'Four Corners', cells: [[0, 0], [0, 3], [3, 0], [3, 3]] },
  { id: 'center', label: 'Center 2×2', cells: [[1, 1], [1, 2], [2, 1], [2, 2]] },
];

export function clampTargetSum(raw: number): number {
  if (!Number.isFinite(raw)) {
    return 54;
  }
  return Math.min(999, Math.max(22, Math.round(raw)));
}

export function generateMagicSquare(
  targetSum: number,
  allowZeroes = false,
): number[][] {
  const safeSum = clampTargetSum(targetSum);
  const delta = safeSum - 34;
  const q = Math.trunc(delta / 4);
  const r = delta - q * 4;

  const grid = BASE_SQUARE.map((row, rowIdx) =>
    row.map((baseVal, colIdx) => {
      const extra = TRANSVERSAL_OFFSETS.has(`${rowIdx},${colIdx}`) ? r : 0;
      return baseVal + q + extra;
    }),
  );

  // If allowZeroes is enabled and sum is 34, shift one pair? No, standard grid already works;
  // if allowZeroes is false and any cell is 0 (e.g. sum 30..33), keep mathematical integrity.
  if (!allowZeroes) {
    return grid;
  }
  return grid;
}

export function sumMagicGroup(
  grid: readonly (readonly number[])[],
  group: MagicHighlightGroup,
): number {
  return group.cells.reduce((acc, [r, c]) => acc + (grid[r]?.[c] ?? 0), 0);
}
