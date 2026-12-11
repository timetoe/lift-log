import type { BlockKind } from './types';

/** Works for both template blocks and session blocks. */
export interface BlockLike<T> {
  id: string;
  kind: BlockKind;
  exercises: T[];
}

function kindFor(count: number): BlockKind {
  return count >= 2 ? 'superset' : 'single';
}

/** Selected blocks must be 2+ and form a contiguous run. */
export function canGroup<B extends BlockLike<unknown>>(blocks: B[], ids: string[]): boolean {
  const idx = ids.map((id) => blocks.findIndex((b) => b.id === id)).filter((i) => i >= 0);
  if (idx.length < 2 || new Set(idx).size !== idx.length) return false;
  idx.sort((a, b) => a - b);
  return idx.every((v, i) => v === idx[0] + i);
}

/** Merge 2+ adjacent blocks into one superset (existing supersets are flattened in). */
export function groupSuperset<T, B extends BlockLike<T>>(blocks: B[], ids: string[]): B[] {
  if (!canGroup(blocks, ids)) throw new Error('Select 2 or more adjacent exercises to superset');
  const idx = ids.map((id) => blocks.findIndex((b) => b.id === id)).sort((a, b) => a - b);
  const first = idx[0];
  const last = idx[idx.length - 1];
  const merged = {
    ...blocks[first],
    kind: 'superset' as const,
    exercises: blocks.slice(first, last + 1).flatMap((b) => b.exercises),
  };
  return [...blocks.slice(0, first), merged, ...blocks.slice(last + 1)];
}

/** Split a superset back into single-exercise blocks. The first keeps the original block id. */
export function ungroupBlock<T, B extends BlockLike<T>>(blocks: B[], blockId: string, makeId: () => string): B[] {
  const i = blocks.findIndex((b) => b.id === blockId);
  if (i < 0) return blocks;
  const b = blocks[i];
  const singles = b.exercises.map((ex, j) => ({
    ...b,
    id: j === 0 ? b.id : makeId(),
    kind: 'single' as const,
    exercises: [ex],
  }));
  return [...blocks.slice(0, i), ...singles, ...blocks.slice(i + 1)];
}

export function moveItem<T>(arr: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= arr.length || to >= arr.length) return arr;
  const copy = arr.slice();
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item);
  return copy;
}

/** Remove one exercise; empty blocks vanish and a 1-exercise superset becomes single. */
export function removeExercise<T, B extends BlockLike<T>>(blocks: B[], blockId: string, exIndex: number): B[] {
  const out: B[] = [];
  for (const b of blocks) {
    if (b.id !== blockId) {
      out.push(b);
      continue;
    }
    const exercises = b.exercises.filter((_, i) => i !== exIndex);
    if (exercises.length > 0) out.push({ ...b, exercises, kind: kindFor(exercises.length) });
  }
  return out;
}

/** Replace one exercise inside a block (immutably). */
export function updateExerciseIn<T, B extends BlockLike<T>>(
  blocks: B[],
  blockId: string,
  exIndex: number,
  fn: (ex: T) => T,
): B[] {
  return blocks.map((b) =>
    b.id !== blockId ? b : { ...b, exercises: b.exercises.map((ex, i) => (i === exIndex ? fn(ex) : ex)) },
  );
}

/** Supersets get letters A, B, C… in order; exercises inside are A1, A2… */
export function supersetLetters(blocks: BlockLike<unknown>[]): Map<string, string> {
  const map = new Map<string, string>();
  let n = 0;
  for (const b of blocks) {
    if (b.kind === 'superset') {
      map.set(b.id, String.fromCharCode(65 + (n % 26)));
      n++;
    }
  }
  return map;
}

/**
 * Should the rest timer start after completing `setIndex` of exercise `exIndex`?
 * Single: always. Superset: only when it's the last exercise in that round — i.e. no later
 * exercise in the block has a set at the same index.
 */
export function completesRound(block: BlockLike<{ sets: unknown[] }>, exIndex: number, setIndex: number): boolean {
  if (block.kind === 'single' || block.exercises.length < 2) return true;
  for (let j = exIndex + 1; j < block.exercises.length; j++) {
    if (block.exercises[j].sets.length > setIndex) return false;
  }
  return true;
}

type NextUpExercise = { id: string; skipped?: boolean; sets: { completed: boolean }[] };

/**
 * The set to do next after completing a set of exercise `afterId`: stay in its block while sets remain
 * (supersets: earliest unfinished round first), else the following blocks, wrapping to earlier ones.
 */
export function nextUpSet(
  blocks: BlockLike<NextUpExercise>[],
  afterId: string,
): { exerciseId: string; setIndex: number } | undefined {
  const start = Math.max(0, blocks.findIndex((b) => b.exercises.some((e) => e.id === afterId)));
  for (let k = 0; k < blocks.length; k++) {
    let best: string | undefined;
    let round = Infinity;
    for (const e of blocks[(start + k) % blocks.length].exercises) {
      const i = e.skipped ? -1 : e.sets.findIndex((s) => !s.completed);
      if (i >= 0 && i < round) {
        best = e.id;
        round = i;
      }
    }
    if (best) return { exerciseId: best, setIndex: round };
  }
  return undefined;
}
