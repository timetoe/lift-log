import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Icon } from '../../components/Icon';
import { NumberInput } from '../../components/NumberInput';
import { ActionSheet, EmptyState, TopBar } from '../../components/ui';
import { supersetLetters } from '../../data/blocks';
import { db } from '../../data/db';
import { deletePastSession, updatePastSession } from '../../data/repo';
import type { LoggedSet, SessionExercise, WorkoutSession } from '../../data/types';
import { formatClock, formatDate, formatDuration, formatSet, formatTime } from '../../lib/format';
import { exerciseOf, useHistory, useLibrary, useSettings } from '../../state/stores';

export function SessionDetailPage() {
  const { id = '' } = useParams();
  const cached = useHistory((s) => s.sessions.find((x) => x.id === id));
  const [session, setSession] = useState<WorkoutSession | null | undefined>(cached);

  useEffect(() => {
    if (cached) setSession(cached);
    else db.sessions.get(id).then((s) => setSession(s ?? null));
  }, [id, cached]);

  if (session === undefined) return <TopBar title="" back />;
  if (session === null)
    return (
      <>
        <TopBar title="Workout" back />
        <EmptyState title="Workout not found" />
      </>
    );
  return <SessionDetail key={session.id} session={session} />;
}

function SessionDetail({ session }: { session: WorkoutSession }) {
  const navigate = useNavigate();
  const exerciseById = useLibrary((s) => s.exerciseById);
  const reloadLastPerformance = useLibrary((s) => s.reloadLastPerformance);
  const { upsert, remove } = useHistory();
  const units = useSettings((s) => s.settings.units);
  const [menu, setMenu] = useState(false);
  const [draft, setDraft] = useState<WorkoutSession | null>(null);
  const editing = !!draft;
  const view = draft ?? session;
  const letters = useMemo(() => supersetLetters(view.blocks), [view.blocks]);

  const updateEx = (blockId: string, exIndex: number, fn: (e: SessionExercise) => SessionExercise) =>
    setDraft((d) =>
      d && {
        ...d,
        blocks: d.blocks.map((b) => (b.id !== blockId ? b : { ...b, exercises: b.exercises.map((e, i) => (i === exIndex ? fn(e) : e)) })),
      },
    );
  const updateSet = (blockId: string, exIndex: number, si: number, patch: Partial<LoggedSet>) =>
    updateEx(blockId, exIndex, (e) => ({ ...e, sets: e.sets.map((s, i) => (i === si ? { ...s, ...patch } : s)) }));

  const save = async () => {
    if (!draft) return;
    const cleaned: WorkoutSession = {
      ...draft,
      name: draft.name.trim() || session.name,
      blocks: draft.blocks
        .map((b) => ({ ...b, exercises: b.exercises.filter((e) => e.sets.length > 0 || e.comment) }))
        .filter((b) => b.exercises.length > 0)
        .map((b) => ({ ...b, kind: b.exercises.length > 1 ? ('superset' as const) : ('single' as const) })),
    };
    await updatePastSession(cleaned);
    await reloadLastPerformance();
    upsert(cleaned);
    setDraft(null);
  };

  const del = async () => {
    if (!confirm('Delete this workout from history? This cannot be undone.')) return;
    await deletePastSession(session.id);
    await reloadLastPerformance();
    remove(session.id);
    navigate('/history', { replace: true });
  };

  const duration = session.finishedAt ? formatDuration(Date.parse(session.finishedAt) - Date.parse(session.startedAt)) : null;

  return (
    <>
      <TopBar
        title={editing ? 'Edit workout' : session.name}
        back={editing ? undefined : true}
        right={
          editing ? (
            <>
              <button className="btn-plain" onClick={() => setDraft(null)}>
                Cancel
              </button>
              <button className="btn-plain strong" onClick={save}>
                Save
              </button>
            </>
          ) : (
            <button className="btn-plain" onClick={() => setMenu(true)} aria-label="Workout options">
              <Icon name="more" />
            </button>
          )
        }
      />
      <div className="pad">
        {editing ? (
          <input
            className="text-input title-input"
            value={view.name}
            onChange={(e) => setDraft((d) => d && { ...d, name: e.target.value })}
            aria-label="Workout name"
          />
        ) : (
          <div className="meta-line">
            {formatDate(session.startedAt)} · {formatTime(session.startedAt)}
            {duration && ` · ${duration}`}
          </div>
        )}
        {editing ? (
          <textarea
            className="text-input"
            rows={2}
            placeholder="Workout comment"
            value={view.sessionComment ?? ''}
            onChange={(e) => setDraft((d) => d && { ...d, sessionComment: e.target.value || undefined })}
          />
        ) : (
          session.sessionComment && <div className="comment">“{session.sessionComment}”</div>
        )}
      </div>

      <div className="blocks">
        {view.blocks.map((b) => {
          const letter = letters.get(b.id);
          const cards = b.exercises.map((ex, ei) => {
            const exercise = exerciseOf(exerciseById, ex.exerciseId);
            const t = exercise.trackingType;
            return (
              <div key={ex.id ?? ei} className="card">
                <div className="card-head">
                  {letter && <span className="ss-tag">{`${letter}${ei + 1}`}</span>}
                  <Link className="card-title link" to={`/exercises/${encodeURIComponent(ex.exerciseId)}`}>
                    {exercise.name}
                  </Link>
                </div>
                {ex.planNote && <div className="plan-note">{ex.planNote}</div>}
                {editing ? (
                  <>
                    {ex.sets.map((s, si) => (
                      <div key={si} className="plan-row">
                        <span className="set-num">{si + 1}</span>
                        {t === 'weight_reps' && (
                          <NumberInput value={s.weight} onChange={(v) => updateSet(b.id, ei, si, { weight: v })} decimal ariaLabel={`Set ${si + 1} weight`} placeholder={units} />
                        )}
                        {t !== 'time' ? (
                          <NumberInput value={s.reps} onChange={(v) => updateSet(b.id, ei, si, { reps: v })} ariaLabel={`Set ${si + 1} reps`} placeholder="reps" />
                        ) : (
                          <NumberInput value={s.seconds} onChange={(v) => updateSet(b.id, ei, si, { seconds: v })} ariaLabel={`Set ${si + 1} seconds`} placeholder="sec" />
                        )}
                        <button
                          className="icon-btn"
                          onClick={() => updateEx(b.id, ei, (e) => ({ ...e, sets: e.sets.filter((_, i) => i !== si) }))}
                          aria-label={`Remove set ${si + 1}`}
                        >
                          <Icon name="close" size={16} />
                        </button>
                      </div>
                    ))}
                    <button
                      className="btn-plain small add-set"
                      onClick={() =>
                        updateEx(b.id, ei, (e) => ({
                          ...e,
                          sets: [...e.sets, { ...(e.sets[e.sets.length - 1] ?? {}), completed: true, completedAt: undefined }],
                        }))
                      }
                    >
                      <Icon name="plus" size={16} /> Add set
                    </button>
                    <textarea
                      className="text-input comment-input"
                      rows={2}
                      placeholder="Comment"
                      value={ex.comment ?? ''}
                      onChange={(e) => updateEx(b.id, ei, (x) => ({ ...x, comment: e.target.value || undefined }))}
                    />
                  </>
                ) : (
                  <>
                    <ol className="set-list">
                      {ex.sets.map((s, si) => (
                        <li key={si}>
                          <span className="set-num">{si + 1}</span> {formatSet(s, t, units)}
                          {s.restBeforeSeconds != null && <span className="rest-before"> · rest {formatClock(s.restBeforeSeconds)}</span>}
                        </li>
                      ))}
                    </ol>
                    {ex.comment && <div className="comment">“{ex.comment}”</div>}
                  </>
                )}
              </div>
            );
          });
          return b.kind === 'superset' ? (
            <section key={b.id} className={`superset ss-${(letter?.charCodeAt(0) ?? 65) % 5}`}>
              <div className="superset-head">
                <span className="superset-label">Superset {letter}</span>
              </div>
              {cards}
            </section>
          ) : (
            <div key={b.id}>{cards}</div>
          );
        })}
      </div>

      <ActionSheet
        open={menu}
        onClose={() => setMenu(false)}
        title={session.name}
        actions={[
          { label: 'Edit', onClick: () => setDraft(structuredClone(session)) },
          { label: 'Delete', danger: true, onClick: del },
        ]}
      />
    </>
  );
}
