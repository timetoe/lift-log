import { useRef, useState } from 'react';
import { Segmented, Toggle, TopBar } from '../../components/ui';
import { backupFilename, createBackup, parseBackup, restoreBackup, summarizeBackup, type BackupFile, type RestoreMode } from '../../data/backup';
import { clearAllData } from '../../data/repo';
import { beep, unlockAudio } from '../../lib/audio';
import { formatClock, formatDate, relativeDays } from '../../lib/format';
import { nowIso } from '../../lib/id';
import { loadAll, useSettings } from '../../state/stores';

const INCREMENTS = [0.5, 1, 1.25, 2, 2.5, 5];

async function shareOrDownload(json: string, filename: string): Promise<boolean> {
  const file = new File([json], filename, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return true;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return false;
      // fall through to download
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}

export function SettingsPage() {
  const settings = useSettings((s) => s.settings);
  const update = useSettings((s) => s.update);
  const fileInput = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<BackupFile | null>(null);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const doExport = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const backup = await createBackup();
      const ok = await shareOrDownload(JSON.stringify(backup), backupFilename());
      if (ok) {
        await update({ lastExportAt: nowIso() });
        setMessage({ text: `Exported ${backup.sessions.length} sessions.` });
      }
    } catch (e) {
      setMessage({ text: `Export failed: ${(e as Error).message}`, error: true });
    } finally {
      setBusy(false);
    }
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setMessage(null);
    try {
      setPending(parseBackup(await file.text()));
    } catch (e) {
      setMessage({ text: (e as Error).message, error: true });
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const doImport = async (mode: RestoreMode) => {
    if (!pending) return;
    const warn =
      mode === 'replace'
        ? 'Replace ALL data on this phone with the backup? Anything not in the backup will be lost.'
        : 'Merge the backup into the data on this phone? Matching items are overwritten by the backup.';
    if (!confirm(warn)) return;
    setBusy(true);
    try {
      await restoreBackup(pending, mode);
      await loadAll();
      setMessage({ text: mode === 'replace' ? 'Backup restored.' : 'Backup merged.' });
      setPending(null);
    } catch (e) {
      setMessage({ text: `Import failed: ${(e as Error).message}`, error: true });
    } finally {
      setBusy(false);
    }
  };

  const deleteAll = async () => {
    if (!confirm('Delete ALL workouts, history, custom exercises and settings on this phone?')) return;
    if (!confirm('Are you absolutely sure? This cannot be undone. Consider exporting a backup first.')) return;
    await clearAllData();
    await loadAll();
    setMessage({ text: 'All data deleted.' });
  };

  const summary = pending && summarizeBackup(pending);

  return (
    <>
      <TopBar large title="Settings" />

      <div className="section-label">Workout</div>
      <div className="group">
        <div className="group-row">
          <span>Units</span>
          <Segmented
            ariaLabel="Units"
            value={settings.units}
            onChange={(units) => update({ units })}
            options={[
              { value: 'kg', label: 'kg' },
              { value: 'lb', label: 'lb' },
            ]}
          />
        </div>
        <div className="group-row">
          <span>Default rest</span>
          <div className="inline-stepper">
            <button className="stepper-btn" onClick={() => update({ defaultRestSeconds: Math.max(0, settings.defaultRestSeconds - 15) })} aria-label="Less rest">
              −
            </button>
            <span className="rest-value">{formatClock(settings.defaultRestSeconds)}</span>
            <button className="stepper-btn" onClick={() => update({ defaultRestSeconds: settings.defaultRestSeconds + 15 })} aria-label="More rest">
              +
            </button>
          </div>
        </div>
        <label className="group-row">
          <span>Weight increment</span>
          <select className="select compact" value={settings.weightIncrement} onChange={(e) => update({ weightIncrement: Number(e.target.value) })}>
            {INCREMENTS.map((i) => (
              <option key={i} value={i}>
                {i} {settings.units}
              </option>
            ))}
          </select>
        </label>
        <div className="group-row">
          <span>Rest timer sound</span>
          <Toggle label="Rest timer sound" checked={settings.soundEnabled} onChange={(soundEnabled) => update({ soundEnabled })} />
        </div>
        <button
          className="group-row group-button"
          onClick={() => {
            unlockAudio();
            beep();
          }}
        >
          Test sound
        </button>
      </div>
      <p className="footnote">Changing units relabels weights; it doesn’t convert them. Sound plays only while the app is open.</p>

      <div className="section-label">Backup</div>
      <div className="group">
        <div className="group-row">
          <span>Last backup</span>
          <span className="muted">{relativeDays(settings.lastExportAt)}</span>
        </div>
        <button className="group-row group-button" onClick={doExport} disabled={busy}>
          Export backup
        </button>
        <button className="group-row group-button" onClick={() => fileInput.current?.click()} disabled={busy}>
          Import backup…
        </button>
        <input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      </div>
      <p className="footnote">Your data lives only on this phone. Export saves a JSON file you can keep in Files or iCloud Drive.</p>

      {summary && (
        <div className="pad">
          <div className="card stack">
            <div className="card-title">Import backup</div>
            <div className="muted small">
              {summary.exportedAt ? `Exported ${formatDate(summary.exportedAt)}. ` : ''}
              {summary.sessions} sessions · {summary.templates} workouts · {summary.exercises} custom exercises
            </div>
            <div className="row-2">
              <button className="btn btn-secondary" disabled={busy} onClick={() => doImport('merge')}>
                Merge
              </button>
              <button className="btn btn-danger" disabled={busy} onClick={() => doImport('replace')}>
                Replace all
              </button>
            </div>
            <button className="btn-plain small center" onClick={() => setPending(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {message && <p className={`pad message ${message.error ? 'error' : ''}`}>{message.text}</p>}

      <div className="section-label">Danger zone</div>
      <div className="group">
        <button className="group-row group-button danger" onClick={deleteAll}>
          Delete all data
        </button>
      </div>

      {import.meta.env.DEV && <DevTools onDone={(text) => setMessage({ text })} />}

      <p className="footnote center">Lift Log v{__APP_VERSION__}</p>
    </>
  );
}

function DevTools({ onDone }: { onDone: (msg: string) => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <>
      <div className="section-label">Developer</div>
      <div className="group">
        <button
          className="group-row group-button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const t0 = performance.now();
            const { seedDatabase } = await import('../../data/seed');
            await seedDatabase(500);
            await loadAll();
            setBusy(false);
            onDone(`Seeded 500 sessions in ${Math.round(performance.now() - t0)}ms.`);
          }}
        >
          Seed 500 sessions
        </button>
      </div>
    </>
  );
}
