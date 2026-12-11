import { memo, useState } from 'react';
import { Icon } from '../../components/Icon';
import { NumberInput, WeightInput } from '../../components/NumberInput';
import type { Exercise, LoggedSet, SessionExercise, TrackingType } from '../../data/types';
import { formatClock } from '../../lib/format';
import * as A from './actions';

export const SetRow = memo(function SetRow({
  blockId,
  exIndex,
  setIndex,
  set,
  trackingType,
  increment,
  nextUp,
}: {
  blockId: string;
  exIndex: number;
  setIndex: number;
  set: LoggedSet;
  trackingType: TrackingType;
  increment: number;
  nextUp?: boolean;
}) {
  const n = setIndex + 1;
  const upd = (patch: Partial<LoggedSet>) => A.updateSet(blockId, exIndex, setIndex, patch);
  return (
    <div
      className={`set-row ${set.completed ? 'done' : ''} ${nextUp ? 'next-up' : ''}`}
      aria-current={nextUp ? 'step' : undefined}
    >
      <span className="set-num">{n}</span>
      {trackingType === 'weight_reps' && (
        <WeightInput value={set.weight} onChange={(v) => upd({ weight: v })} step={increment} ariaLabel={`Set ${n} weight`} />
      )}
      {trackingType !== 'time' ? (
        <NumberInput value={set.reps} onChange={(v) => upd({ reps: v })} ariaLabel={`Set ${n} reps`} placeholder="reps" className="reps-input" />
      ) : (
        <NumberInput value={set.seconds} onChange={(v) => upd({ seconds: v })} ariaLabel={`Set ${n} seconds`} placeholder="0" className="reps-input" />
      )}
      {trackingType === 'reps_only' && <span className="unit-hint">reps</span>}
      {trackingType === 'time' && <span className="unit-hint">sec</span>}
      <button
        className={`check-btn ${set.completed ? 'checked' : ''}`}
        onClick={() => A.toggleSet(blockId, exIndex, setIndex)}
        aria-label={set.completed ? `Undo set ${n}` : `Complete set ${n}`}
        aria-pressed={set.completed}
      >
        <Icon name="check" size={24} strokeWidth={3} />
      </button>
    </div>
  );
});

export const ExerciseCard = memo(function ExerciseCard({
  blockId,
  exIndex,
  ex,
  exercise,
  lastSummary,
  label,
  increment,
  units,
  onMenu,
  nextSetIndex,
  restSeconds,
}: {
  blockId: string;
  exIndex: number;
  ex: SessionExercise;
  exercise: Exercise;
  lastSummary?: string;
  label?: string;
  increment: number;
  units: string;
  onMenu: (blockId: string, exIndex: number) => void;
  nextSetIndex?: number;
  /** Rest taken after this exercise's sets; 0 when none (including mid-superset). */
  restSeconds: number;
}) {
  const [editingComment, setEditingComment] = useState(false);
  const t = exercise.trackingType;
  const doneCount = ex.sets.filter((s) => s.completed).length;

  return (
    <article className={`card ex-card ${ex.skipped ? 'skipped' : ''}`}>
      <div className="card-head">
        {label && <span className="ss-tag">{label}</span>}
        <span className="card-title">{exercise.name}</span>
        <span className="spacer" />
        <span className="muted small">
          {doneCount}/{ex.sets.length}
        </span>
        <button className="icon-btn" onClick={() => onMenu(blockId, exIndex)} aria-label={`Options for ${exercise.name}`}>
          <Icon name="more" />
        </button>
      </div>
      {ex.planNote && <div className="plan-note">{ex.planNote}</div>}
      {lastSummary && <div className="last-perf">Last: {lastSummary}</div>}

      {ex.skipped ? (
        <button className="btn-plain small" onClick={() => A.toggleSkip(blockId, exIndex)}>
          Skipped — tap to unskip
        </button>
      ) : (
        <>
          <div className="planned-rest">{restSeconds > 0 ? `Rest ${formatClock(restSeconds)}` : 'No rest'}</div>
          {t === 'weight_reps' && (
            <div className="set-row set-header" aria-hidden="true">
              <span className="set-num">Set</span>
              <span className="stepper-label">{units}</span>
              <span className="reps-label">Reps</span>
              <span className="check-label" />
            </div>
          )}
          {ex.sets.map((s, i) => (
            <SetRow key={i} blockId={blockId} exIndex={exIndex} setIndex={i} set={s} trackingType={t} increment={increment} nextUp={i === nextSetIndex} />
          ))}
          <div className="card-actions">
            <button className="btn-plain small" onClick={() => A.addSet(blockId, exIndex)}>
              <Icon name="plus" size={16} /> Set
            </button>
            <button className="btn-plain small" onClick={() => A.removeLastSet(blockId, exIndex)} disabled={ex.sets.length <= 1}>
              <Icon name="minus" size={16} /> Set
            </button>
            <span className="spacer" />
            {!ex.comment && !editingComment && (
              <button className="btn-plain small" onClick={() => setEditingComment(true)}>
                <Icon name="comment" size={16} /> Comment
              </button>
            )}
          </div>
        </>
      )}
      {(editingComment || ex.comment) && (
        <textarea
          className="text-input comment-input"
          placeholder="Comment for today (e.g. short set, back pain)"
          value={ex.comment ?? ''}
          rows={2}
          autoFocus={editingComment && !ex.comment}
          onChange={(e) => A.setComment(blockId, exIndex, e.target.value)}
          onBlur={() => setEditingComment(false)}
        />
      )}
    </article>
  );
});
