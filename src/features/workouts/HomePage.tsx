import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Icon } from '../../components/Icon';
import { ActionSheet, EmptyState, TopBar } from '../../components/ui';
import { emptySession, sessionFromTemplate } from '../../data/sessionFactory';
import type { WorkoutTemplate } from '../../data/types';
import { daysSince, formatElapsed, relativeDays } from '../../lib/format';
import { newId, nowIso } from '../../lib/id';
import { useActive, useHistory, useLibrary, useSettings } from '../../state/stores';
import { useNow } from '../active/useNow';

export function HomePage() {
  const navigate = useNavigate();
  const { templates, lastPerformance, saveTemplate, deleteTemplate } = useLibrary();
  const active = useActive((s) => s.record);
  const start = useActive((s) => s.start);
  const discard = useActive((s) => s.discard);
  const [menuFor, setMenuFor] = useState<WorkoutTemplate | null>(null);

  const sorted = useMemo(
    () =>
      [...templates].sort((a, b) => {
        const la = a.lastPerformedAt ?? '';
        const lb = b.lastPerformedAt ?? '';
        if (la !== lb) return la < lb ? 1 : -1;
        return a.updatedAt < b.updatedAt ? 1 : -1;
      }),
    [templates],
  );

  const confirmReplaceActive = async () => {
    if (!active) return true;
    if (!confirm(`"${active.session.name}" is still in progress. Discard it and start a new workout?`)) return false;
    await discard();
    return true;
  };

  const startTemplate = async (t: WorkoutTemplate) => {
    if (!(await confirmReplaceActive())) return;
    start(sessionFromTemplate(t, lastPerformance, nowIso()));
    navigate('/active');
  };

  const quickStart = async () => {
    if (!(await confirmReplaceActive())) return;
    start(emptySession(nowIso()));
    navigate('/active');
  };

  const duplicate = (t: WorkoutTemplate) => {
    const now = nowIso();
    const copy: WorkoutTemplate = {
      ...structuredClone(t),
      id: newId(),
      name: `${t.name} (copy)`,
      createdAt: now,
      updatedAt: now,
      lastPerformedAt: undefined,
    };
    copy.blocks = copy.blocks.map((b) => ({ ...b, id: newId(), exercises: b.exercises.map((e) => ({ ...e, id: newId() })) }));
    saveTemplate(copy);
  };

  return (
    <>
      <TopBar large title="Workouts" />
      <div className="pad stack">
        {active && <ResumeBanner />}
        <BackupReminder />
        <div className="row-2">
          <Link to="/workouts/new" className="btn btn-secondary">
            <Icon name="plus" size={18} /> New workout
          </Link>
          <button className="btn btn-secondary" onClick={quickStart}>
            <Icon name="play" size={16} /> Quick start
          </button>
        </div>
      </div>

      {sorted.length === 0 ? (
        <EmptyState title="No workouts yet">
          Create a workout to reuse it every session, or use Quick start to log as you go.
        </EmptyState>
      ) : (
        <ul className="card-list pad-x">
          {sorted.map((t) => {
            const count = t.blocks.reduce((n, b) => n + b.exercises.length, 0);
            return (
              <li key={t.id} className="card template-card">
                <button className="template-main" onClick={() => startTemplate(t)}>
                  <span className="card-title">{t.name}</span>
                  <span className="list-sub">
                    {count} exercise{count === 1 ? '' : 's'}
                    {t.lastPerformedAt ? ` · ${relativeDays(t.lastPerformedAt)}` : ''}
                  </span>
                </button>
                <button className="icon-btn" onClick={() => setMenuFor(t)} aria-label={`Options for ${t.name}`}>
                  <Icon name="more" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <ActionSheet
        open={!!menuFor}
        onClose={() => setMenuFor(null)}
        title={menuFor?.name}
        actions={
          menuFor
            ? [
                { label: 'Start workout', onClick: () => startTemplate(menuFor) },
                { label: 'Edit', onClick: () => navigate(`/workouts/${menuFor.id}/edit`) },
                { label: 'Duplicate', onClick: () => duplicate(menuFor) },
                {
                  label: 'Delete',
                  danger: true,
                  onClick: () => {
                    if (confirm(`Delete "${menuFor.name}"? Past sessions are kept.`)) deleteTemplate(menuFor.id);
                  },
                },
              ]
            : []
        }
      />
    </>
  );
}

function ResumeBanner() {
  const record = useActive((s) => s.record);
  const now = useNow(1000);
  if (!record) return null;
  return (
    <Link to="/active" className="banner banner-accent">
      <span>
        <strong>Resume workout</strong>
        <span className="banner-sub">
          {record.session.name} · {formatElapsed(now - Date.parse(record.session.startedAt))}
        </span>
      </span>
      <Icon name="chevron" />
    </Link>
  );
}

function BackupReminder() {
  const settings = useSettings((s) => s.settings);
  const update = useSettings((s) => s.update);
  const oldest = useHistory((s) => s.oldestStartedAt);
  // Never backed up → count from the first logged workout, so new users aren't nagged.
  const since = daysSince(settings.lastExportAt ?? oldest);
  const sinceDismiss = daysSince(settings.backupReminderDismissedAt);
  const show = since != null && since > 30 && (sinceDismiss == null || sinceDismiss > 30);
  if (!show) return null;
  return (
    <div className="banner">
      <Link to="/settings" className="banner-main">
        <strong>Back up your data</strong>
        <span className="banner-sub">
          {settings.lastExportAt ? `Last backup ${relativeDays(settings.lastExportAt)}.` : 'No backup yet.'} Data lives only on this phone.
        </span>
      </Link>
      <button className="icon-btn" onClick={() => update({ backupReminderDismissedAt: nowIso() })} aria-label="Dismiss">
        <Icon name="close" size={18} />
      </button>
    </div>
  );
}
