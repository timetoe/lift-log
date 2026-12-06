import { useEffect, useRef } from 'react';
import { HashRouter, NavLink, Navigate, Route, Routes, useLocation } from 'react-router';
import { Icon, type IconName } from './components/Icon';
import { UpdateToast } from './components/UpdateToast';
import { ActiveWorkoutPage } from './features/active/ActiveWorkoutPage';
import { RestTimerBar } from './features/active/RestTimerBar';
import { ExerciseDetailPage } from './features/exercises/ExerciseDetailPage';
import { ExerciseEditPage } from './features/exercises/ExerciseEditPage';
import { ExercisesPage } from './features/exercises/ExercisesPage';
import { HistoryPage } from './features/history/HistoryPage';
import { SessionDetailPage } from './features/history/SessionDetailPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { HomePage } from './features/workouts/HomePage';
import { WorkoutEditorPage } from './features/workouts/WorkoutEditorPage';

const TABS: { to: string; label: string; icon: IconName; match: (p: string) => boolean }[] = [
  { to: '/', label: 'Workouts', icon: 'dumbbell', match: (p) => p === '/' },
  { to: '/history', label: 'History', icon: 'history', match: (p) => p.startsWith('/history') },
  { to: '/exercises', label: 'Exercises', icon: 'list', match: (p) => p.startsWith('/exercises') },
  { to: '/settings', label: 'Settings', icon: 'gear', match: (p) => p.startsWith('/settings') },
];

function TabBar() {
  const { pathname } = useLocation();
  return (
    <nav className="tabbar" aria-label="Main">
      {TABS.map((t) => (
        <NavLink key={t.to} to={t.to} className={`tab ${t.match(pathname) ? 'active' : ''}`} replace>
          <Icon name={t.icon} size={24} />
          <span>{t.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}

function Shell() {
  const { pathname } = useLocation();
  const scroller = useRef<HTMLElement>(null);
  const hideTabs = pathname === '/active' || pathname.startsWith('/workouts/');

  // New screen → start at the top.
  useEffect(() => {
    scroller.current?.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="app">
      <main className="screen" ref={scroller}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/active" element={<ActiveWorkoutPage />} />
          <Route path="/workouts/new" element={<WorkoutEditorPage />} />
          <Route path="/workouts/:id/edit" element={<WorkoutEditorPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/history/:id" element={<SessionDetailPage />} />
          <Route path="/exercises" element={<ExercisesPage />} />
          <Route path="/exercises/new" element={<ExerciseEditPage />} />
          <Route path="/exercises/:id" element={<ExerciseDetailPage />} />
          <Route path="/exercises/:id/edit" element={<ExerciseEditPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <RestTimerBar />
      {!hideTabs && <TabBar />}
      {hideTabs && <div className="safe-bottom" />}
      <UpdateToast />
    </div>
  );
}

export function App() {
  return (
    <HashRouter>
      <Shell />
    </HashRouter>
  );
}
