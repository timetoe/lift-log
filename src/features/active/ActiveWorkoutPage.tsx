import { useCallback, useMemo, useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { ExercisePicker } from '../../components/ExercisePicker';
import { Icon } from '../../components/Icon';
import { ActionSheet, EmptyState, Sheet } from '../../components/ui';
import { nextUpSet, supersetLetters } from '../../data/blocks';
import { countCompletedSets, countExercisesDone, finalizeSession } from '../../data/sessionFactory';
import { formatDuration, formatElapsed, summarizeSets } from '../../lib/format';
import { nowIso } from '../../lib/id';
import { useWakeLock } from '../../lib/wakeLock';
import { exerciseOf, useActive, useLibrary, useSettings } from '../../state/stores';
import * as A from './actions';
import { ExerciseCard } from './ExerciseCard';
import { useNow } from './useNow';

type Target = { blockId: string; exIndex: number };

export function ActiveWorkoutPage() {
  const record = useActive((s) => s.record);
  useWakeLock(!!record);
  if (!record) return <Navigate to="/" replace />;
  return <ActiveWorkout />;
}

function ElapsedClock({ startedAt }: { startedAt: string }) {
  const now = useNow(1000);
  return <span className="elapsed">{formatElapsed(now - Date.parse(startedAt))}</span>;
}

function ActiveWorkout() {
  const navigate = useNavigate();
  const session = useActive((s) => s.record!.session);
  const discard = useActive((s) => s.discard);
  const nextUpAfter = useActive((s) => s.record!.nextUpAfter);
  const exerciseById = useLibrary((s) => s.exerciseById);
  const lastPerformance = useLibrary((s) => s.lastPerformance);
  const { units, weightIncrement, defaultRestSeconds } = useSettings((s) => s.settings);

  const [menu, setMenu] = useState<Target | null>(null);
  const [workoutMenu, setWorkoutMenu] = useState(false);
  const [picker, setPicker] = useState<{ mode: 'add' } | ({ mode: 'swap' } & Target) | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [editingNote, setEditingNote] = useState(false);

  const letters = useMemo(() => supersetLetters(session.blocks), [session.blocks]);
  const next = nextUpAfter ? nextUpSet(session.blocks, nextUpAfter) : undefined;
  const onMenu = useCallback((blockId: string, exIndex: number) => setMenu({ blockId, exIndex }), []);

  const lastSummary = (exerciseId: string) => {
    const l = lastPerformance[exerciseId];
    if (!l || l.sessionId === session.id) return undefined;
    return summarizeSets(l.sets, exerciseOf(exerciseById, exerciseId).trackingType, units);
  };

  const menuIdx = menu ? session.blocks.findIndex((b) => b.id === menu.blockId) : -1;
  const menuEx = menu ? session.blocks.find((b) => b.id === menu.blockId)?.exercises[menu.exIndex] : undefined;

  const doDiscard = async () => {
    if (!confirm('Discard this workout? Nothing will be saved.')) return;
    await discard();
    navigate('/', { replace: true });
  };

  return (
    <div className="active-page">
      <header className="topbar">
        <div className="topbar-row">
          <div className="topbar-side">
            <button className="btn-plain" onClick={() => navigate('/')} aria-label="Minimise workout">
              <Icon name="down" />
            </button>
          </div>
          <div className="topbar-title active-title">
            <span className="active-name">{session.name}</span>
            <ElapsedClock startedAt={session.startedAt} />
          </div>
          <div className="topbar-side topbar-right">
            <button className="btn-plain" onClick={() => setWorkoutMenu(true)} aria-label="Workout options">
              <Icon name="more" />
            </button>
            <button className="btn btn-primary btn-small" onClick={() => setFinishing(true)}>
              Finish
            </button>
          </div>
        </div>
      </header>

      {(editingNote || session.sessionComment) && (
        <div className="pad">
          <textarea
            className="text-input"
            rows={2}
            placeholder="Workout note"
            value={session.sessionComment ?? ''}
            autoFocus={editingNote && !session.sessionComment}
            onChange={(e) => A.setSessionNote(e.target.value)}
            onBlur={() => setEditingNote(false)}
          />
        </div>
      )}

      {session.blocks.length === 0 && (
        <EmptyState title="Empty workout">Add exercises as you go.</EmptyState>
      )}

      <div className="blocks">
        {session.blocks.map((block) => {
          const letter = letters.get(block.id);
          const cards = block.exercises.map((ex, ei) => (
            <ExerciseCard
              key={ex.id}
              blockId={block.id}
              exIndex={ei}
              ex={ex}
              exercise={exerciseOf(exerciseById, ex.exerciseId)}
              lastSummary={lastSummary(ex.exerciseId)}
              label={letter ? `${letter}${ei + 1}` : undefined}
              increment={weightIncrement}
              units={units}
              onMenu={onMenu}
              // Supersets only rest after the last exercise, matching the timer in toggleSet.
              restSeconds={block.kind === 'superset' && ei < block.exercises.length - 1 ? 0 : (ex.restSeconds ?? defaultRestSeconds)}
              nextSetIndex={ex.id === next?.exerciseId ? next.setIndex : undefined}
            />
          ));
          if (block.kind === 'single') return <div key={block.id}>{cards}</div>;
          return (
            <section key={block.id} className={`superset ss-${(letter?.charCodeAt(0) ?? 65) % 5}`} aria-label={`Superset ${letter}`}>
              <div className="superset-head">
                <span className="superset-label">Superset {letter}</span>
                <span className="muted small">Rest after {letter}{block.exercises.length}</span>
              </div>
              {cards}
            </section>
          );
        })}
      </div>

      <div className="pad stack">
        <button className="btn btn-secondary btn-block" onClick={() => setPicker({ mode: 'add' })}>
          <Icon name="plus" size={18} /> Add exercise
        </button>
        <button className="btn-plain danger small center" onClick={doDiscard}>
          Discard workout
        </button>
      </div>

      <ActionSheet
        open={!!menu}
        onClose={() => setMenu(null)}
        title={menuEx ? exerciseOf(exerciseById, menuEx.exerciseId).name : undefined}
        actions={
          menu && menuEx
            ? [
                ...(menuIdx > 0 ? [{ label: 'Move up', onClick: () => A.moveBlock(menu.blockId, -1) }] : []),
                ...(menuIdx >= 0 && menuIdx < session.blocks.length - 1
                  ? [{ label: 'Move down', onClick: () => A.moveBlock(menu.blockId, 1) }]
                  : []),
                {
                  label: menuEx.planNote ? 'Edit exercise note' : 'Add exercise note',
                  onClick: () => {
                    const note = prompt('Exercise note (shown every time)', menuEx.planNote ?? '');
                    if (note !== null) A.setPlanNote(menu.blockId, menu.exIndex, note.trim());
                  },
                },
                { label: 'Swap exercise', onClick: () => setPicker({ mode: 'swap', ...menu }) },
                { label: menuEx.skipped ? 'Unskip' : 'Skip exercise', onClick: () => A.toggleSkip(menu.blockId, menu.exIndex) },
                {
                  label: 'View history',
                  onClick: () => navigate(`/exercises/${encodeURIComponent(menuEx.exerciseId)}`),
                },
                {
                  label: 'Remove from workout',
                  danger: true,
                  onClick: () => {
                    if (!menuEx.sets.some((s) => s.completed) || confirm('Remove this exercise and its logged sets?')) {
                      A.removeExercise(menu.blockId, menu.exIndex);
                    }
                  },
                },
              ]
            : []
        }
      />

      <ActionSheet
        open={workoutMenu}
        onClose={() => setWorkoutMenu(false)}
        title={session.name}
        actions={[
          {
            label: 'Rename workout',
            onClick: () => {
              const name = prompt('Workout name', session.name);
              if (name?.trim()) A.renameSession(name.trim());
            },
          },
          { label: session.sessionComment ? 'Edit note' : 'Add note', onClick: () => setEditingNote(true) },
          { label: 'Add exercise', onClick: () => setPicker({ mode: 'add' }) },
          { label: 'Discard workout', danger: true, onClick: doDiscard },
        ]}
      />

      <ExercisePicker
        open={!!picker}
        title={picker?.mode === 'swap' ? 'Swap exercise' : 'Add exercise'}
        onClose={() => setPicker(null)}
        onPick={(id) => {
          if (picker?.mode === 'swap') A.swapExercise(picker.blockId, picker.exIndex, id);
          else A.addExercise(id);
          setPicker(null);
        }}
      />

      <FinishSheet open={finishing} onClose={() => setFinishing(false)} />
    </div>
  );
}

function FinishSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const session = useActive((s) => s.record?.session);
  const finish = useActive((s) => s.finish);
  const discard = useActive((s) => s.discard);
  const templateExists = useLibrary((s) => !!session?.templateId && s.templates.some((t) => t.id === session.templateId));
  const [saving, setSaving] = useState(false);
  if (!session) return null;

  const sets = countCompletedSets(session);
  const exercises = countExercisesDone(session);
  const duration = Date.now() - Date.parse(session.startedAt);

  const save = async (updateTemplate: boolean) => {
    setSaving(true);
    try {
      const final = finalizeSession({ ...session, sessionComment: session.sessionComment?.trim() || undefined }, nowIso());
      await finish(final, updateTemplate);
      navigate(`/history/${final.id}`, { replace: true });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Finish workout">
      <div className="summary">
        <div className="stat">
          <div className="stat-value">{formatDuration(duration)}</div>
          <div className="stat-label">Duration</div>
        </div>
        <div className="stat">
          <div className="stat-value">{exercises}</div>
          <div className="stat-label">Exercises</div>
        </div>
        <div className="stat">
          <div className="stat-value">{sets}</div>
          <div className="stat-label">Sets</div>
        </div>
      </div>
      {sets === 0 ? (
        <div className="stack">
          <p className="muted center">No sets completed yet — tap ✓ on a set to log it.</p>
          <button className="btn btn-secondary btn-block" onClick={onClose}>
            Keep going
          </button>
          <button
            className="btn btn-danger btn-block"
            onClick={async () => {
              if (!confirm('Discard this workout?')) return;
              await discard();
              navigate('/', { replace: true });
            }}
          >
            Discard workout
          </button>
        </div>
      ) : (
        <div className="stack">
          <textarea
            className="text-input"
            rows={2}
            placeholder="Workout comment (optional)"
            value={session.sessionComment ?? ''}
            onChange={(e) => A.setSessionNote(e.target.value)}
          />
          {templateExists ? (
            <>
              <p className="muted small center">Update the workout template with today’s weights/reps?</p>
              <div className="row-2">
                <button className="btn btn-secondary" disabled={saving} onClick={() => save(false)}>
                  No, just save
                </button>
                <button className="btn btn-primary" disabled={saving} onClick={() => save(true)}>
                  Yes, update
                </button>
              </div>
            </>
          ) : (
            <button className="btn btn-primary btn-block" disabled={saving} onClick={() => save(false)}>
              Save workout
            </button>
          )}
          <button className="btn-plain center" onClick={onClose}>
            Keep going
          </button>
        </div>
      )}
    </Sheet>
  );
}
