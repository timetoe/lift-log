import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { filterExercises } from '../../components/ExercisePicker';
import { Icon } from '../../components/Icon';
import { Chips, EmptyState, TopBar } from '../../components/ui';
import { MUSCLE_GROUPS, type MuscleGroup } from '../../data/types';
import { useLibrary } from '../../state/stores';

export function ExercisesPage() {
  const exercises = useLibrary((s) => s.exercises);
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState<MuscleGroup | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const archivedCount = useMemo(() => exercises.filter((e) => e.archived).length, [exercises]);
  const list = useMemo(
    () => filterExercises(exercises.filter((e) => showArchived || !e.archived), query, muscle),
    [exercises, query, muscle, showArchived],
  );

  return (
    <>
      <TopBar
        large
        title="Exercises"
        right={
          <button className="btn-plain" onClick={() => navigate('/exercises/new')} aria-label="New exercise">
            <Icon name="plus" size={26} />
          </button>
        }
      />
      <div className="sticky-tools">
        <div className="search">
          <Icon name="search" size={18} />
          <input
            type="search"
            placeholder="Search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoCorrect="off"
            autoCapitalize="off"
          />
        </div>
        <Chips value={muscle} options={MUSCLE_GROUPS} onChange={setMuscle} />
      </div>
      {list.length === 0 ? (
        <EmptyState title="No exercises found">
          <Link to="/exercises/new" className="btn btn-secondary">
            Create “{query.trim() || 'new exercise'}”
          </Link>
        </EmptyState>
      ) : (
        <ul className="list">
          {list.map((e) => (
            <li key={e.id}>
              <Link className="list-row" to={`/exercises/${encodeURIComponent(e.id)}`}>
                <span className="list-main">
                  <span className="list-title">
                    {e.name}
                    {e.isCustom && <span className="badge">custom</span>}
                    {e.archived && <span className="badge badge-muted">archived</span>}
                  </span>
                  <span className="list-sub">
                    {e.muscleGroup} · {e.equipment}
                  </span>
                </span>
                <Icon name="chevron" size={18} />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {archivedCount > 0 && (
        <div className="pad center">
          <button className="btn-plain small" onClick={() => setShowArchived((v) => !v)}>
            {showArchived ? 'Hide archived' : `Show archived (${archivedCount})`}
          </button>
        </div>
      )}
    </>
  );
}
