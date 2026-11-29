import { Component, type ReactNode } from 'react';
import { exportBackup } from '../../lib/files';

interface State {
  error: Error | null;
}

/** Fängt unerwartete Darstellungsfehler ab, damit keine Daten verloren gehen. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error(error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        <h1 className="font-display text-[24px] font-semibold">Hier ist etwas schiefgelaufen</h1>
        <p className="max-w-md text-[14px] text-ink-3">Deine Daten sind gespeichert. Lade die Ansicht neu oder exportiere zur Sicherheit eine Sicherung.</p>
        <code className="max-w-md truncate rounded-lg bg-sunken px-3 py-1 text-[12px] text-ink-3">{this.state.error.message}</code>
        <div className="flex gap-2">
          <button type="button" className="h-10 rounded-xl border border-line bg-surface px-4 font-semibold" onClick={() => exportBackup()}>
            Sicherung exportieren
          </button>
          <button
            type="button"
            className="h-10 rounded-xl bg-accent px-4 font-semibold text-accent-ink"
            onClick={() => {
              this.setState({ error: null });
              location.hash = '#/';
            }}
          >
            Zum Dashboard
          </button>
        </div>
      </div>
    );
  }
}
