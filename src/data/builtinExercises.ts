import type { Equipment, Exercise, MuscleGroup, TrackingType } from './types';

type Def = [name: string, muscle: MuscleGroup, equipment: Equipment, tracking?: TrackingType];

const DEFS: Def[] = [
  // Chest
  ['Bench Press', 'chest', 'barbell'],
  ['Incline Bench Press', 'chest', 'barbell'],
  ['Decline Bench Press', 'chest', 'barbell'],
  ['Dumbbell Bench Press', 'chest', 'dumbbell'],
  ['Incline Dumbbell Press', 'chest', 'dumbbell'],
  ['Dumbbell Fly', 'chest', 'dumbbell'],
  ['Cable Crossover', 'chest', 'cable'],
  ['Chest Press Machine', 'chest', 'machine'],
  ['Pec Deck', 'chest', 'machine'],
  ['Push-up', 'chest', 'bodyweight', 'reps_only'],
  ['Dip', 'chest', 'bodyweight', 'reps_only'],
  // Back
  ['Deadlift', 'back', 'barbell'],
  ['Barbell Row', 'back', 'barbell'],
  ['Dumbbell Row', 'back', 'dumbbell'],
  ['T-Bar Row', 'back', 'barbell'],
  ['Pull-up', 'back', 'bodyweight', 'reps_only'],
  ['Chin-up', 'back', 'bodyweight', 'reps_only'],
  ['Lat Pulldown', 'back', 'cable'],
  ['Seated Cable Row', 'back', 'cable'],
  ['Machine Row', 'back', 'machine'],
  ['Back Extension', 'back', 'bodyweight', 'reps_only'],
  ['Shrug', 'back', 'dumbbell'],
  // Shoulders
  ['Overhead Press', 'shoulders', 'barbell'],
  ['Dumbbell Shoulder Press', 'shoulders', 'dumbbell'],
  ['Arnold Press', 'shoulders', 'dumbbell'],
  ['Shoulder Press Machine', 'shoulders', 'machine'],
  ['Lateral Raise', 'shoulders', 'dumbbell'],
  ['Cable Lateral Raise', 'shoulders', 'cable'],
  ['Front Raise', 'shoulders', 'dumbbell'],
  ['Rear Delt Fly', 'shoulders', 'dumbbell'],
  ['Face Pull', 'shoulders', 'cable'],
  ['Upright Row', 'shoulders', 'barbell'],
  ['Band Pull-Apart', 'shoulders', 'band', 'reps_only'],
  // Arms
  ['Barbell Curl', 'arms', 'barbell'],
  ['Dumbbell Curl', 'arms', 'dumbbell'],
  ['Hammer Curl', 'arms', 'dumbbell'],
  ['Preacher Curl', 'arms', 'barbell'],
  ['Cable Curl', 'arms', 'cable'],
  ['Tricep Pushdown', 'arms', 'cable'],
  ['Overhead Tricep Extension', 'arms', 'dumbbell'],
  ['Skull Crusher', 'arms', 'barbell'],
  ['Close-Grip Bench Press', 'arms', 'barbell'],
  ['Bench Dip', 'arms', 'bodyweight', 'reps_only'],
  // Legs
  ['Back Squat', 'legs', 'barbell'],
  ['Front Squat', 'legs', 'barbell'],
  ['Goblet Squat', 'legs', 'dumbbell'],
  ['Hack Squat', 'legs', 'machine'],
  ['Leg Press', 'legs', 'machine'],
  ['Leg Extension', 'legs', 'machine'],
  ['Lying Leg Curl', 'legs', 'machine'],
  ['Seated Leg Curl', 'legs', 'machine'],
  ['Romanian Deadlift', 'legs', 'barbell'],
  ['Walking Lunge', 'legs', 'dumbbell'],
  ['Bulgarian Split Squat', 'legs', 'dumbbell'],
  ['Standing Calf Raise', 'legs', 'machine'],
  ['Seated Calf Raise', 'legs', 'machine'],
  // Glutes
  ['Hip Thrust', 'glutes', 'barbell'],
  ['Glute Bridge', 'glutes', 'bodyweight', 'reps_only'],
  ['Sumo Deadlift', 'glutes', 'barbell'],
  ['Cable Kickback', 'glutes', 'cable'],
  ['Hip Abduction Machine', 'glutes', 'machine'],
  ['Step-up', 'glutes', 'dumbbell'],
  // Core
  ['Plank', 'core', 'bodyweight', 'time'],
  ['Side Plank', 'core', 'bodyweight', 'time'],
  ['Crunch', 'core', 'bodyweight', 'reps_only'],
  ['Hanging Leg Raise', 'core', 'bodyweight', 'reps_only'],
  ['Cable Crunch', 'core', 'cable'],
  ['Ab Wheel Rollout', 'core', 'other', 'reps_only'],
  ['Russian Twist', 'core', 'bodyweight', 'reps_only'],
  ['Dead Bug', 'core', 'bodyweight', 'reps_only'],
  // Full body
  ['Power Clean', 'full body', 'barbell'],
  ['Thruster', 'full body', 'barbell'],
  ['Kettlebell Swing', 'full body', 'kettlebell'],
  ['Turkish Get-up', 'full body', 'kettlebell'],
  ['Burpee', 'full body', 'bodyweight', 'reps_only'],
  ["Farmer's Carry", 'full body', 'dumbbell', 'time'],
  // Cardio
  ['Running', 'cardio', 'other', 'time'],
  ['Rowing Machine', 'cardio', 'machine', 'time'],
  ['Cycling', 'cardio', 'machine', 'time'],
  ['Elliptical', 'cardio', 'machine', 'time'],
  ['Stair Climber', 'cardio', 'machine', 'time'],
  ['Jump Rope', 'cardio', 'other', 'time'],
];

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/'/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** Hardcoded library. IDs are stable — never change them once shipped. */
export const BUILTIN_EXERCISES: readonly Exercise[] = DEFS.map(([name, muscleGroup, equipment, trackingType]) => ({
  id: `builtin-${slugify(name)}`,
  name,
  muscleGroup,
  equipment,
  trackingType: trackingType ?? 'weight_reps',
  isCustom: false,
  archived: false,
}));
