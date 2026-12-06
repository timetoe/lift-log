import { describe, expect, it } from 'vitest';
import { canGroup, completesRound, groupSuperset, moveItem, removeExercise, supersetLetters, ungroupBlock } from './blocks';
import type { BlockKind } from './types';

type B = { id: string; kind: BlockKind; exercises: { name: string; sets: unknown[] }[] };
const single = (id: string, sets = 3): B => ({ id, kind: 'single', exercises: [{ name: id, sets: Array(sets).fill(0) }] });

describe('superset grouping', () => {
  const blocks = [single('a'), single('b'), single('c'), single('d')];

  it('groups adjacent blocks into one superset in place', () => {
    const out = groupSuperset(blocks, ['c', 'b']);
    expect(out.map((b) => b.id)).toEqual(['a', 'b', 'd']);
    expect(out[1].kind).toBe('superset');
    expect(out[1].exercises.map((e) => e.name)).toEqual(['b', 'c']);
  });

  it('rejects non-adjacent or fewer than 2 blocks', () => {
    expect(canGroup(blocks, ['a', 'c'])).toBe(false);
    expect(canGroup(blocks, ['a'])).toBe(false);
    expect(canGroup(blocks, ['a', 'a'])).toBe(false);
    expect(() => groupSuperset(blocks, ['a', 'c'])).toThrow();
  });

  it('flattens an existing superset when grouping with a neighbour', () => {
    const once = groupSuperset(blocks, ['a', 'b']);
    const twice = groupSuperset(once, ['a', 'c']);
    expect(twice).toHaveLength(2);
    expect(twice[0].exercises.map((e) => e.name)).toEqual(['a', 'b', 'c']);
  });

  it('ungroups into singles, keeping order and the first id', () => {
    let n = 0;
    const grouped = groupSuperset(blocks, ['b', 'c']);
    const out = ungroupBlock(grouped, 'b', () => `new${++n}`);
    expect(out.map((b) => b.id)).toEqual(['a', 'b', 'new1', 'd']);
    expect(out.every((b) => b.kind === 'single' && b.exercises.length === 1)).toBe(true);
    expect(out[2].exercises[0].name).toBe('c');
  });

  it('removing from a 2-exercise superset leaves a single; removing the last drops the block', () => {
    const grouped = groupSuperset(blocks, ['a', 'b']);
    const out = removeExercise(grouped, 'a', 0);
    expect(out[0]).toMatchObject({ id: 'a', kind: 'single' });
    expect(out[0].exercises[0].name).toBe('b');
    expect(removeExercise(out, 'a', 0).map((b) => b.id)).toEqual(['c', 'd']);
  });

  it('labels supersets A, B… skipping singles', () => {
    const out = groupSuperset(groupSuperset(blocks, ['a', 'b']), ['c', 'd']);
    const letters = supersetLetters([single('x'), ...out]);
    expect(letters.get('x')).toBeUndefined();
    expect(letters.get('a')).toBe('A');
    expect(letters.get('c')).toBe('B');
  });

  it('moveItem reorders and ignores out-of-range moves', () => {
    expect(moveItem([1, 2, 3], 0, 2)).toEqual([2, 3, 1]);
    expect(moveItem([1, 2, 3], 0, 5)).toEqual([1, 2, 3]);
  });
});

describe('rest timing in supersets', () => {
  it('single blocks always start rest', () => {
    expect(completesRound(single('a'), 0, 0)).toBe(true);
  });

  it('only the last exercise of a round starts rest', () => {
    const ss: B = { id: 's', kind: 'superset', exercises: [{ name: 'a', sets: [1, 1, 1] }, { name: 'b', sets: [1, 1, 1] }] };
    expect(completesRound(ss, 0, 0)).toBe(false);
    expect(completesRound(ss, 1, 0)).toBe(true);
  });

  it('handles uneven set counts: extra sets of an earlier exercise end the round', () => {
    const ss: B = { id: 's', kind: 'superset', exercises: [{ name: 'a', sets: [1, 1, 1, 1] }, { name: 'b', sets: [1, 1, 1] }] };
    expect(completesRound(ss, 0, 2)).toBe(false);
    expect(completesRound(ss, 0, 3)).toBe(true);
  });
});
