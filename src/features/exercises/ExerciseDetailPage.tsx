import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { TRACKING_LABELS } from '../../components/ExerciseForm';
import { Icon } from '../../components/Icon';
import { LineChart } from '../../components/LineChart';
import { ActionSheet, EmptyState, TopBar } from '../../components/ui';
import { isExerciseUsed, sessionsForExercise } from '../../data/repo';
import type { LoggedSet, WorkoutSession } from '../../data/types';
import { bestSet, formatDate, formatSet } from '../../lib/format';
import { exerciseOf, useLibrary, useSettings } from '../../state/stores';

export function ExerciseDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const exercise = exerciseOf(useLibrary((s) => s.exerciseById), id);
  const saveExercise = useLibrary((s) => s.saveExercise);
  const deleteExercise = useLibrary((s) => s.deleteExercise);
  const units = useSettings((s) => s.settings.units);
  const [sessions, setSessions] = useState<WorkoutSession[] | null>(null);
  const [used, setUsed] = useState(true);
  const [menu, setMenu] = useState(false);

  useEffect(() => {
    let alive = true;
    sessionsForExercise(id).then((s) => alive && setSessions(s));
    isExerciseUsed(id).then((u) => alive && setUsed(u));
    return () => {
      alive = false;
    };
  }, [id]);

  const t = exercise.trackingType;
  const rows = useMemo(
    () =>
      (sessions ?? [])
        .map((s) => ({
          session: s,
          sets: s.blocks.flatMap((b) => b.exercises.filter((e) => e.exerciseId === id).flatMap((e) => e.sets.filter((x) => x.completed))),
          comments: s.blocks.flatMap((b) => b.exercises.filter((e) => e.exerciseId === id && e.comment).map((e) => e.comment!)),
        }))
        .filter((r) => r.sets.length > 0 || r.comments.length > 0),
    [sessions, id],
  );

  const metric = (s: LoggedSet | undefined) => (t === 'time' ? s?.seconds : t === 'reps_only' ? s?.reps : s?.weight) ?? 0;
  const allSets = rows.flatMap((r) => r.sets);
  const best = bestSet(allSets, t);
  const points = rows
    .filter((r) => r.sets.length)
    .map((r) => ({ x: Date.parse(r.session.startedAt), y: metric(bestSet(r.sets, t)) }))
    .reverse();
  const chartUnit = t === 'time' ? 's' : t === 'reps_only' ? 'reps' : units;
  const chartLabel = t === 'time' ? 'Longest set over time' : t === 'reps_only' ? 'Most reps over time' : 'Top weight over time';

  return (
    <>
      <TopBar
        title={exercise.name}
        back
        right={
          exercise.isCustom && (
            <button className="btn-plain" onClick={() => setMenu(true)} aria-label="Exercise options">
              <Icon name="more" />
            </button>
          )
        }
      />
      <div className="pad">
        <div className="meta-line">
          {exercise.muscleGroup} · {exercise.equipment} · {TRACKING_LABELS[t]}
          {exercise.isCustom && <span className="badge">custom</span>}
          {exercise.archived && <span className="badge badge-muted">archived</span>}
        </div>

        {sessions === null ? null : rows.length === 0 ? (
          <EmptyState title="No history yet">Log this exercise in a workout and it will show up here.</EmptyState>
        ) : (
          <>
            <div className="stat-row">
              <div className="stat">
                <div className="stat-value">{best ? formatSet(best, t, units) : '—'}</div>
                <div className="stat-label">Best set</div>
              </div>
              <div className="stat">
                <div className="stat-value">{rows.length}</div>
                <div className="stat-label">Sessions</div>
              </div>
            </div>
            <LineChart points={points} unit={chartUnit} label={chartLabel} />
            <div className="section-label flush">History</div>
            <ul className="card-list">
              {rows.map((r) => (
                <li key={r.session.id} className="card">
                  <Link to={`/history/${r.session.id}`} className="card-link">
                    <div className="card-head">
                      <span className="card-title">{formatDate(r.session.startedAt)}</span>
                      <span className="muted small">{r.session.name}</span>
                    </div>
                    <div className="set-chips">
                      {r.sets.map((s, i) => (
                        <span key={i} className={`set-chip ${s === bestSet(r.sets, t) ? 'best' : ''}`}>
                          {formatSet(s, t, units)}
                        </span>
                      ))}
                    </div>
                    {r.comments.map((c, i) => (
                      <div key={i} className="comment">
                        “{c}”
                      </div>
                    ))}
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      <ActionSheet
        open={menu}
        onClose={() => setMenu(false)}
        title={exercise.name}
        actions={[
          { label: 'Edit', onClick: () => navigate(`/exercises/${encodeURIComponent(id)}/edit`) },
          {
            label: exercise.archived ? 'Unarchive' : 'Archive',
            onClick: () => saveExercise({ ...exercise, archived: !exercise.archived }),
          },
          {
            label: 'Delete',
            danger: true,
            hidden: used,
            onClick: async () => {
              if (!confirm(`Delete "${exercise.name}"?`)) return;
              await deleteExercise(id);
              navigate('/exercises', { replace: true });
            },
          },
        ]}
      />
    </>
  );
}
