import { useNavigate, useParams } from 'react-router';
import { ExerciseForm } from '../../components/ExerciseForm';
import { EmptyState, TopBar } from '../../components/ui';
import { useLibrary } from '../../state/stores';

export function ExerciseEditPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const existing = useLibrary((s) => (id ? s.exerciseById[id] : undefined));

  if (id && (!existing || !existing.isCustom)) {
    return (
      <>
        <TopBar title="Edit exercise" back />
        <EmptyState title="Only custom exercises can be edited" />
      </>
    );
  }

  return (
    <>
      <TopBar title={existing ? 'Edit exercise' : 'New exercise'} back />
      <div className="pad">
        <ExerciseForm
          initial={existing}
          onSaved={(e) => navigate(`/exercises/${encodeURIComponent(e.id)}`, { replace: true })}
          onCancel={() => navigate(-1)}
        />
      </div>
    </>
  );
}
