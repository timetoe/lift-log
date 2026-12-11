// Active-session mutations. Each one persists immediately (see useActive.mutate).
import { completesRound, moveItem, removeExercise as removeEx, updateExerciseIn } from '../../data/blocks';
import { hasIncompleteSets, newSessionExercise, nextSetFrom, patchSetFillForward, prefillSet } from '../../data/sessionFactory';
import type { LoggedSet, SessionBlock, SessionExercise, WorkoutSession } from '../../data/types';
import { newId, nowIso } from '../../lib/id';
import { startRest } from '../../lib/timer';
import { useActive, useLibrary, useSettings } from '../../state/stores';

const mutate = (fn: (s: WorkoutSession) => WorkoutSession) => useActive.getState().mutate(fn);

function updateEx(blockId: string, exIndex: number, fn: (ex: SessionExercise) => SessionExercise) {
  mutate((s) => ({ ...s, blocks: updateExerciseIn<SessionExercise, SessionBlock>(s.blocks, blockId, exIndex, fn) }));
}

/** Edits carry forward into later, not-yet-completed sets that were blank or matched. */
export function updateSet(blockId: string, exIndex: number, setIndex: number, patch: Partial<LoggedSet>) {
  updateEx(blockId, exIndex, (ex) => ({ ...ex, sets: patchSetFillForward(ex.sets, setIndex, patch, (s) => s.completed) }));
}

/** Seconds between the latest earlier set completion in the session (any exercise) and `at`. */
export function restBefore(session: WorkoutSession, at: string): number | undefined {
  let prev = -Infinity;
  for (const b of session.blocks)
    for (const e of b.exercises)
      for (const s of e.sets) if (s.completed && s.completedAt) prev = Math.max(prev, Date.parse(s.completedAt));
  return Number.isFinite(prev) ? Math.max(0, Math.round((Date.parse(at) - prev) / 1000)) : undefined;
}

/** Tap ✓: complete (and maybe start rest) or un-complete. */
export function toggleSet(blockId: string, exIndex: number, setIndex: number) {
  const record = useActive.getState().record;
  if (!record) return;
  const block = record.session.blocks.find((b) => b.id === blockId);
  const ex = block?.exercises[exIndex];
  const set = ex?.sets[setIndex];
  if (!block || !ex || !set) return;

  if (set.completed) {
    updateSet(blockId, exIndex, setIndex, { completed: false, completedAt: undefined, restBeforeSeconds: undefined });
    return;
  }
  const completedAt = nowIso();
  const restBeforeSeconds = restBefore(record.session, completedAt);
  updateEx(blockId, exIndex, (e) => ({
    ...e,
    skipped: false,
    sets: e.sets.map((s, i) => (i === setIndex ? { ...s, completed: true, completedAt, restBeforeSeconds } : s)),
  }));
  useActive.getState().setNextUpAfter(undefined);
  // Any completed set ends the running rest, including mid-superset; a new one may start below.
  useActive.getState().setRest(null);

  const after = useActive.getState().record?.session;
  if (after && completesRound(block, exIndex, setIndex) && hasIncompleteSets(after)) {
    // Supersets use the rest configured on their last exercise ("rest after round").
    const restEx = block.kind === 'superset' ? block.exercises[block.exercises.length - 1] : ex;
    const secs = restEx.restSeconds ?? useSettings.getState().settings.defaultRestSeconds;
    if (secs > 0) {
      useActive.getState().setRest(startRest(secs));
      useActive.getState().setNextUpAfter(ex.id);
    }
  }
}

export function addSet(blockId: string, exIndex: number) {
  updateEx(blockId, exIndex, (ex) => ({ ...ex, sets: [...ex.sets, nextSetFrom(ex.sets)] }));
}

export function removeLastSet(blockId: string, exIndex: number) {
  updateEx(blockId, exIndex, (ex) => (ex.sets.length <= 1 ? ex : { ...ex, sets: ex.sets.slice(0, -1) }));
}

export function setComment(blockId: string, exIndex: number, comment: string) {
  updateEx(blockId, exIndex, (ex) => ({ ...ex, comment: comment || undefined }));
}

export function toggleSkip(blockId: string, exIndex: number) {
  updateEx(blockId, exIndex, (ex) => ({ ...ex, skipped: !ex.skipped }));
}

export function removeExercise(blockId: string, exIndex: number) {
  mutate((s) => ({ ...s, blocks: removeEx<SessionExercise, SessionBlock>(s.blocks, blockId, exIndex) }));
}

/** Swap keeps the set count; uncompleted sets are re-prefilled from the new exercise's history. */
export function swapExercise(blockId: string, exIndex: number, exerciseId: string) {
  const last = useLibrary.getState().lastPerformance[exerciseId];
  updateEx(blockId, exIndex, (ex) => ({
    ...ex,
    exerciseId,
    planNote: undefined,
    skipped: false,
    sets: ex.sets.map((s, i) => (s.completed ? s : prefillSet(i, undefined, last))),
  }));
}

export function addExercise(exerciseId: string) {
  const { lastPerformance } = useLibrary.getState();
  const rest = useSettings.getState().settings.defaultRestSeconds;
  const ex = newSessionExercise(exerciseId, lastPerformance, rest);
  mutate((s) => ({ ...s, blocks: [...s.blocks, { id: newId(), kind: 'single', exercises: [ex] }] }));
}

export function renameSession(name: string) {
  mutate((s) => ({ ...s, name }));
}

/** Move a whole block (single exercise or superset) up/down the workout. */
export function moveBlock(blockId: string, delta: -1 | 1) {
  mutate((s) => {
    const i = s.blocks.findIndex((b) => b.id === blockId);
    return i < 0 ? s : { ...s, blocks: moveItem(s.blocks, i, i + delta) };
  });
}

export function setSessionNote(note: string) {
  mutate((s) => ({ ...s, sessionComment: note || undefined }));
}

/** Persistent exercise note (shown every time; saved to the template if it's updated on finish). */
export function setPlanNote(blockId: string, exIndex: number, note: string) {
  updateEx(blockId, exIndex, (ex) => ({ ...ex, planNote: note || undefined }));
}
