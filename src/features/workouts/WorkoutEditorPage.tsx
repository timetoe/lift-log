import { memo, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router';
import { ExercisePicker } from '../../components/ExercisePicker';
import { Icon } from '../../components/Icon';
import { NumberInput } from '../../components/NumberInput';
import { EmptyState, TopBar } from '../../components/ui';
import { canGroup, groupSuperset, moveItem, removeExercise, supersetLetters, ungroupBlock, updateExerciseIn } from '../../data/blocks';
import { patchSetFillForward, plannedSetsFromLast } from '../../data/sessionFactory';
import type { Block, Exercise, PlannedExercise, PlannedSet, Units, WorkoutTemplate } from '../../data/types';
import { formatClock } from '../../lib/format';
import { newId, nowIso } from '../../lib/id';
import { exerciseOf, useLibrary, useSettings } from '../../state/stores';

function newTemplate(): WorkoutTemplate {
  const now = nowIso();
  return { id: newId(), name: '', blocks: [], createdAt: now, updatedAt: now };
}

export function WorkoutEditorPage() {
  const { id } = useParams();
  const existing = useLibrary((s) => (id ? s.templates.find((t) => t.id === id) : undefined));
  if (id && !existing) {
    return (
      <>
        <TopBar title="Edit workout" back="/" />
        <EmptyState title="Workout not found" />
      </>
    );
  }
  return <Editor key={id ?? 'new'} initial={existing ? structuredClone(existing) : newTemplate()} isNew={!existing} />;
}

function Editor({ initial, isNew }: { initial: WorkoutTemplate; isNew: boolean }) {
  const navigate = useNavigate();
  const { exerciseById, lastPerformance, saveTemplate } = useLibrary();
  const settings = useSettings((s) => s.settings);
  const [draft, setDraft] = useState(initial);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const initialJson = useRef(JSON.stringify(initial));
  const dirty = JSON.stringify(draft) !== initialJson.current;

  const setBlocks = (fn: (b: Block[]) => Block[]) => setDraft((d) => ({ ...d, blocks: fn(d.blocks) }));
  const letters = useMemo(() => supersetLetters(draft.blocks), [draft.blocks]);

  const addExercise = (exerciseId: string) => {
    setPickerOpen(false);
    const pe: PlannedExercise = {
      id: newId(),
      exerciseId,
      sets: plannedSetsFromLast(lastPerformance[exerciseId]),
      restSeconds: settings.defaultRestSeconds,
    };
    setBlocks((b) => [...b, { id: newId(), kind: 'single', exercises: [pe] }]);
  };

  const save = async () => {
    await saveTemplate({ ...draft, name: draft.name.trim() || 'Untitled workout', updatedAt: nowIso() });
    navigate('/', { replace: true });
  };

  const cancel = () => {
    if (dirty && !confirm('Discard changes to this workout?')) return;
    navigate(-1);
  };

  const toggleSelect = (blockId: string) =>
    setSelected((s) => (s.includes(blockId) ? s.filter((x) => x !== blockId) : [...s, blockId]));

  const groupable = canGroup(draft.blocks, selected);

  return (
    <div className="editor">
      <header className="topbar">
        <div className="topbar-row">
          <div className="topbar-side">
            <button className="btn-plain" onClick={cancel}>
              Cancel
            </button>
          </div>
          <h1 className="topbar-title">{isNew ? 'New workout' : 'Edit workout'}</h1>
          <div className="topbar-side topbar-right">
            <button className="btn-plain strong" onClick={save} disabled={draft.blocks.length === 0 && !draft.name.trim()}>
              Save
            </button>
          </div>
        </div>
      </header>

      <div className="pad">
        <input
          className="text-input title-input"
          placeholder="Workout name"
          value={draft.name}
          onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
          autoCapitalize="words"
          aria-label="Workout name"
        />
      </div>

      {draft.blocks.length >= 2 && (
        <div className="editor-toolbar">
          <button
            className={`btn btn-small ${selecting ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              setSelecting((v) => !v);
              setSelected([]);
            }}
          >
            {selecting ? 'Done' : 'Superset…'}
          </button>
          {selecting && <span className="muted small">Select 2+ adjacent exercises</span>}
        </div>
      )}

      {draft.blocks.length === 0 && <EmptyState title="No exercises yet">Add exercises to build this workout.</EmptyState>}

      <div className="blocks">
        {draft.blocks.map((block, bi) => {
          const letter = letters.get(block.id);
          const moveBlock = (dir: -1 | 1) => setBlocks((b) => moveItem(b, bi, bi + dir));
          const isSel = selected.includes(block.id);
          const selectBox = selecting && (
            <button
              className={`select-box ${isSel ? 'checked' : ''}`}
              onClick={() => toggleSelect(block.id)}
              aria-label={isSel ? 'Deselect' : 'Select'}
              aria-pressed={isSel}
            >
              {isSel && <Icon name="check" size={16} strokeWidth={3} />}
            </button>
          );
          const cards = block.exercises.map((pe, ei) => (
            <PlannedExerciseCard
              key={pe.id}
              pe={pe}
              exercise={exerciseOf(exerciseById, pe.exerciseId)}
              label={letter ? `${letter}${ei + 1}` : undefined}
              units={settings.units}
              lead={block.kind === 'single' ? selectBox : null}
              restLabel={block.kind === 'single' ? 'Rest' : ei === block.exercises.length - 1 ? 'Rest after round' : null}
              onChange={(next) => setBlocks((b) => updateExerciseIn(b, block.id, ei, () => next))}
              onRemove={() => setBlocks((b) => removeExercise(b, block.id, ei))}
              onUp={
                block.kind === 'single'
                  ? bi > 0 ? () => moveBlock(-1) : undefined
                  : ei > 0
                    ? () => setBlocks((b) => b.map((x) => (x.id === block.id ? { ...x, exercises: moveItem(x.exercises, ei, ei - 1) } : x)))
                    : undefined
              }
              onDown={
                block.kind === 'single'
                  ? bi < draft.blocks.length - 1 ? () => moveBlock(1) : undefined
                  : ei < block.exercises.length - 1
                    ? () => setBlocks((b) => b.map((x) => (x.id === block.id ? { ...x, exercises: moveItem(x.exercises, ei, ei + 1) } : x)))
                    : undefined
              }
            />
          ));
          if (block.kind === 'single') return <div key={block.id}>{cards}</div>;
          return (
            <section key={block.id} className={`superset ss-${(letter?.charCodeAt(0) ?? 65) % 5}`}>
              <div className="superset-head">
                {selectBox}
                <span className="superset-label">Superset {letter}</span>
                <span className="spacer" />
                <button className="icon-btn" onClick={() => moveBlock(-1)} disabled={bi === 0} aria-label="Move superset up">
                  <Icon name="up" size={18} />
                </button>
                <button className="icon-btn" onClick={() => moveBlock(1)} disabled={bi === draft.blocks.length - 1} aria-label="Move superset down">
                  <Icon name="down" size={18} />
                </button>
                <button className="btn-plain small" onClick={() => setBlocks((b) => ungroupBlock(b, block.id, newId))}>
                  Ungroup
                </button>
              </div>
              {cards}
            </section>
          );
        })}
      </div>

      <div className="pad">
        {selecting ? (
          <button
            className="btn btn-primary btn-block"
            disabled={!groupable}
            onClick={() => {
              setBlocks((b) => groupSuperset(b, selected));
              setSelected([]);
              setSelecting(false);
            }}
          >
            {selected.length < 2 ? 'Select exercises to superset' : groupable ? `Superset ${selected.length} blocks` : 'Selection must be adjacent'}
          </button>
        ) : (
          <button className="btn btn-secondary btn-block" onClick={() => setPickerOpen(true)}>
            <Icon name="plus" size={18} /> Add exercise
          </button>
        )}
      </div>

      <ExercisePicker open={pickerOpen} onClose={() => setPickerOpen(false)} onPick={addExercise} />
    </div>
  );
}

const PlannedExerciseCard = memo(function PlannedExerciseCard({
  pe,
  exercise,
  label,
  units,
  lead,
  restLabel,
  onChange,
  onRemove,
  onUp,
  onDown,
}: {
  pe: PlannedExercise;
  exercise: Exercise;
  label?: string;
  units: Units;
  lead: ReactNode;
  restLabel: string | null; // null = no rest after this exercise (mid-superset)
  onChange: (pe: PlannedExercise) => void;
  onRemove: () => void;
  onUp?: () => void;
  onDown?: () => void;
}) {
  const t = exercise.trackingType;
  const setSet = (i: number, patch: Partial<PlannedSet>) => onChange({ ...pe, sets: patchSetFillForward(pe.sets, i, patch) });
  const addSet = () => onChange({ ...pe, sets: [...pe.sets, { ...(pe.sets[pe.sets.length - 1] ?? {}) }] });
  const removeSet = (i: number) => onChange({ ...pe, sets: pe.sets.filter((_, j) => j !== i) });
  const rest = (d: number) => onChange({ ...pe, restSeconds: Math.max(0, pe.restSeconds + d) });

  return (
    <div className="card editor-card">
      <div className="card-head">
        {lead}
        {label && <span className="ss-tag">{label}</span>}
        <span className="card-title">{exercise.name}</span>
        <span className="spacer" />
        <button className="icon-btn" onClick={onUp} disabled={!onUp} aria-label="Move up">
          <Icon name="up" size={18} />
        </button>
        <button className="icon-btn" onClick={onDown} disabled={!onDown} aria-label="Move down">
          <Icon name="down" size={18} />
        </button>
        <button className="icon-btn danger" onClick={onRemove} aria-label={`Remove ${exercise.name}`}>
          <Icon name="trash" size={18} />
        </button>
      </div>

      <div className="plan-sets">
        <div className="plan-row plan-header">
          <span>Set</span>
          {t === 'weight_reps' && <span>{units}</span>}
          {t !== 'time' && <span>Reps</span>}
          {t === 'time' && <span>Seconds</span>}
          <span />
        </div>
        {pe.sets.map((s, i) => (
          <div className="plan-row" key={i}>
            <span className="set-num">{i + 1}</span>
            {t === 'weight_reps' && (
              <NumberInput value={s.targetWeight} onChange={(v) => setSet(i, { targetWeight: v })} decimal ariaLabel={`Set ${i + 1} weight`} placeholder="—" />
            )}
            {t !== 'time' && (
              <NumberInput value={s.targetReps} onChange={(v) => setSet(i, { targetReps: v })} ariaLabel={`Set ${i + 1} reps`} placeholder="—" />
            )}
            {t === 'time' && (
              <NumberInput value={s.targetSeconds} onChange={(v) => setSet(i, { targetSeconds: v })} ariaLabel={`Set ${i + 1} seconds`} placeholder="—" />
            )}
            <button className="icon-btn" onClick={() => removeSet(i)} disabled={pe.sets.length <= 1} aria-label={`Remove set ${i + 1}`}>
              <Icon name="close" size={16} />
            </button>
          </div>
        ))}
        <button className="btn-plain small add-set" onClick={addSet}>
          <Icon name="plus" size={16} /> Add set
        </button>
      </div>

      {restLabel != null && (
      <div className="rest-row">
        <span className="muted">{restLabel}</span>
        <button className="stepper-btn" onClick={() => rest(-15)} aria-label="Less rest">
          <Icon name="minus" size={16} />
        </button>
        <span className="rest-value">{formatClock(pe.restSeconds)}</span>
        <button className="stepper-btn" onClick={() => rest(15)} aria-label="More rest">
          <Icon name="plus" size={16} />
        </button>
      </div>
      )}

      <input
        className="text-input note-input"
        placeholder="Plan note (shown every time)"
        value={pe.planNote ?? ''}
        onChange={(e) => onChange({ ...pe, planNote: e.target.value || undefined })}
      />
    </div>
  );
});
