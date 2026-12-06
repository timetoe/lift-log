import { useMemo, useState } from 'react';
import { MUSCLE_GROUPS, type Exercise, type MuscleGroup } from '../data/types';
import { useLibrary } from '../state/stores';
import { ExerciseForm } from './ExerciseForm';
import { Icon } from './Icon';
import { Chips } from './ui';

/** Filter by muscle + query; exact name first, then names starting with the query, then the rest. */
export function filterExercises(list: Exercise[], query: string, muscle: MuscleGroup | null): Exercise[] {
  const q = query.trim().toLowerCase();
  const out = list.filter(
    (e) =>
      (!muscle || e.muscleGroup === muscle) &&
      (!q || e.name.toLowerCase().includes(q) || e.equipment.includes(q) || e.muscleGroup.includes(q)),
  );
  if (!q) return out;
  const rank = (e: Exercise) => {
    const n = e.name.toLowerCase();
    return n === q ? 0 : n.startsWith(q) ? 1 : n.includes(q) ? 2 : 3;
  };
  return out.sort((a, b) => rank(a) - rank(b));
}

/** Full-screen picker: search, muscle filter, recent at top, "Create new" at the bottom. */
export function ExercisePicker({
  open,
  title = 'Add exercise',
  onClose,
  onPick,
}: {
  open: boolean;
  title?: string;
  onClose: () => void;
  onPick: (exerciseId: string) => void;
}) {
  const exercises = useLibrary((s) => s.exercises);
  const lastPerformance = useLibrary((s) => s.lastPerformance);
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState<MuscleGroup | null>(null);
  const [creating, setCreating] = useState(false);

  const active = useMemo(() => exercises.filter((e) => !e.archived), [exercises]);
  const filtered = useMemo(() => filterExercises(active, query, muscle), [active, query, muscle]);
  const recent = useMemo(() => {
    if (query || muscle) return [];
    const byId = new Map(active.map((e) => [e.id, e]));
    return Object.values(lastPerformance)
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .map((p) => byId.get(p.exerciseId))
      .filter((e): e is Exercise => !!e)
      .slice(0, 8);
  }, [active, lastPerformance, query, muscle]);

  if (!open) return null;
  const exactMatch = !!query.trim() && filtered.some((e) => e.name.toLowerCase() === query.trim().toLowerCase());

  const pick = (id: string) => {
    setQuery('');
    setMuscle(null);
    setCreating(false);
    onPick(id);
  };

  const row = (e: Exercise) => (
    <li key={e.id}>
      <button className="list-row" onClick={() => pick(e.id)}>
        <span className="list-main">
          <span className="list-title">
            {e.name}
            {e.isCustom && <span className="badge">custom</span>}
          </span>
          <span className="list-sub">
            {e.muscleGroup} · {e.equipment}
          </span>
        </span>
        <Icon name="plus" size={20} />
      </button>
    </li>
  );

  return (
    <div className="fullscreen" role="dialog" aria-modal="true" aria-label={title}>
      <header className="topbar">
        <div className="topbar-row">
          <div className="topbar-side">
            <button className="btn-plain" onClick={creating ? () => setCreating(false) : onClose}>
              {creating ? 'Back' : 'Cancel'}
            </button>
          </div>
          <h1 className="topbar-title">{creating ? 'New exercise' : title}</h1>
          <div className="topbar-side" />
        </div>
        {!creating && (
          <>
            <div className="search">
              <Icon name="search" size={18} />
              <input
                type="search"
                placeholder="Search exercises"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                autoCorrect="off"
                autoCapitalize="off"
              />
            </div>
            <Chips value={muscle} options={MUSCLE_GROUPS} onChange={setMuscle} />
          </>
        )}
      </header>
      <div className="fullscreen-body">
        {creating ? (
          <div className="pad">
            <ExerciseForm initialName={query} onSaved={(e) => pick(e.id)} onCancel={() => setCreating(false)} />
          </div>
        ) : (
          <>
            {recent.length > 0 && (
              <>
                <div className="section-label">Recent</div>
                <ul className="list">{recent.map(row)}</ul>
              </>
            )}
            <div className="section-label">{query || muscle ? `${filtered.length} results` : 'All exercises'}</div>
            <ul className="list">{filtered.map(row)}</ul>
            {!exactMatch && (
              <div className="pad">
                <button className="btn btn-secondary btn-block" onClick={() => setCreating(true)}>
                  <Icon name="plus" size={18} /> Create new exercise{query.trim() ? ` “${query.trim()}”` : ''}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
