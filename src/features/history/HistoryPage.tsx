import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { Icon } from '../../components/Icon';
import { EmptyState, TopBar } from '../../components/ui';
import type { WorkoutSession } from '../../data/types';
import { formatDate, formatDuration, formatMonth, formatTime } from '../../lib/format';
import { useHistory } from '../../state/stores';

export function HistoryPage() {
  const { sessions, hasMore, loading, loadMore } = useHistory();
  const sentinel = useRef<HTMLDivElement>(null);

  // Infinite scroll: load 20 more when the sentinel nears the viewport.
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasMore) return;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && loadMore(20), { rootMargin: '600px' });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, loadMore, sessions.length]);

  const groups: { month: string; items: WorkoutSession[] }[] = [];
  for (const s of sessions) {
    const month = formatMonth(s.startedAt);
    const g = groups[groups.length - 1];
    if (g?.month === month) g.items.push(s);
    else groups.push({ month, items: [s] });
  }

  return (
    <>
      <TopBar large title="History" />
      {sessions.length === 0 && !hasMore ? (
        <EmptyState title="No workouts logged yet">Finished workouts will appear here.</EmptyState>
      ) : (
        groups.map((g) => (
          <section key={g.month}>
            <div className="section-label">{g.month}</div>
            <ul className="list">
              {g.items.map((s) => {
                const count = s.blocks.reduce((n, b) => n + b.exercises.length, 0);
                return (
                  <li key={s.id}>
                    <Link to={`/history/${s.id}`} className="list-row">
                      <span className="list-main">
                        <span className="list-title">{s.name}</span>
                        <span className="list-sub">
                          {formatDate(s.startedAt)} · {formatTime(s.startedAt)}
                          {s.finishedAt ? ` · ${formatDuration(Date.parse(s.finishedAt) - Date.parse(s.startedAt))}` : ''} · {count} exercise
                          {count === 1 ? '' : 's'}
                        </span>
                      </span>
                      <Icon name="chevron" size={18} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
      <div ref={sentinel} className="sentinel">
        {loading && <span className="muted small">Loading…</span>}
      </div>
    </>
  );
}
