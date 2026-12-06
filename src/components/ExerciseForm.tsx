import { useState } from 'react';
import { EQUIPMENT, MUSCLE_GROUPS, type Equipment, type Exercise, type MuscleGroup, type TrackingType } from '../data/types';
import { newId } from '../lib/id';
import { useLibrary } from '../state/stores';
import { Segmented } from './ui';

export const TRACKING_LABELS: Record<TrackingType, string> = {
  weight_reps: 'Weight + reps',
  reps_only: 'Reps only',
  time: 'Time',
};

export function findDuplicateName(name: string, exercises: Exercise[], ignoreId?: string): Exercise | undefined {
  const n = name.trim().toLowerCase();
  return exercises.find((e) => e.id !== ignoreId && e.name.trim().toLowerCase() === n);
}

/** Create or edit a custom exercise. */
export function ExerciseForm({
  initial,
  initialName = '',
  onSaved,
  onCancel,
}: {
  initial?: Exercise;
  initialName?: string;
  onSaved: (e: Exercise) => void;
  onCancel: () => void;
}) {
  const exercises = useLibrary((s) => s.exercises);
  const saveExercise = useLibrary((s) => s.saveExercise);
  const [name, setName] = useState(initial?.name ?? initialName);
  const [muscleGroup, setMuscle] = useState<MuscleGroup>(initial?.muscleGroup ?? 'chest');
  const [equipment, setEquipment] = useState<Equipment>(initial?.equipment ?? 'barbell');
  const [trackingType, setTracking] = useState<TrackingType>(initial?.trackingType ?? 'weight_reps');
  const [touched, setTouched] = useState(false);

  const trimmed = name.trim();
  const dup = trimmed ? findDuplicateName(trimmed, exercises, initial?.id) : undefined;
  const error = !trimmed ? 'Name is required' : dup ? `"${dup.name}" already exists${dup.archived ? ' (archived)' : ''}` : null;

  const submit = async () => {
    setTouched(true);
    if (error) return;
    const e: Exercise = {
      id: initial?.id ?? newId(),
      name: trimmed,
      muscleGroup,
      equipment,
      trackingType,
      isCustom: true,
      archived: initial?.archived ?? false,
    };
    await saveExercise(e);
    onSaved(e);
  };

  return (
    <form
      className="form"
      onSubmit={(ev) => {
        ev.preventDefault();
        submit();
      }}
    >
      <label className="field">
        <span className="field-label">Name</span>
        <input
          className="text-input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => setTouched(true)}
          placeholder="e.g. Landmine Press"
          autoCapitalize="words"
          autoFocus={!initial}
        />
        {touched && error && <span className="field-error">{error}</span>}
      </label>
      <label className="field">
        <span className="field-label">Muscle group</span>
        <select className="select" value={muscleGroup} onChange={(e) => setMuscle(e.target.value as MuscleGroup)}>
          {MUSCLE_GROUPS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span className="field-label">Equipment</span>
        <select className="select" value={equipment} onChange={(e) => setEquipment(e.target.value as Equipment)}>
          {EQUIPMENT.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </label>
      <div className="field">
        <span className="field-label">Tracking</span>
        <Segmented
          ariaLabel="Tracking type"
          value={trackingType}
          onChange={setTracking}
          options={(Object.keys(TRACKING_LABELS) as TrackingType[]).map((v) => ({ value: v, label: TRACKING_LABELS[v] }))}
        />
      </div>
      <div className="form-actions">
        <button type="button" className="btn btn-secondary" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={touched && !!error}>
          {initial ? 'Save' : 'Create exercise'}
        </button>
      </div>
    </form>
  );
}
