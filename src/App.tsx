import { lazy, Suspense, useEffect } from 'react';
import { HashRouter, Route, Routes } from 'react-router-dom';
import { useStore } from './data/store';
import { AppShell } from './components/layout/AppShell';
import { ErrorBoundary } from './components/layout/ErrorBoundary';
import { LogoMark } from './components/layout/Brand';
import { ThemeSync } from './components/layout/services';
import { Dashboard } from './pages/Dashboard';
import { Button } from './components/ui/primitives';

const Grades = lazy(() => import('./pages/Grades'));
const SubjectDetail = lazy(() => import('./pages/SubjectDetail'));
const Timetable = lazy(() => import('./pages/Timetable'));
const YellowCards = lazy(() => import('./pages/YellowCards'));
const Jokers = lazy(() => import('./pages/Jokers'));
const HomeworkPage = lazy(() => import('./pages/Homework'));
const Exams = lazy(() => import('./pages/Exams'));
const CalendarPage = lazy(() => import('./pages/Calendar'));
const Rules = lazy(() => import('./pages/Rules'));
const Statistics = lazy(() => import('./pages/Statistics'));
const Goals = lazy(() => import('./pages/Goals'));
const SettingsPage = lazy(() => import('./pages/Settings'));
const Onboarding = lazy(() => import('./pages/Onboarding'));
const NotFound = lazy(() => import('./pages/NotFound'));

function Splash({ text = 'School Hub wird geladen …' }: { text?: string }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4" role="status">
      <LogoMark className="size-12 animate-pulse" />
      <p className="text-[14px] text-ink-3">{text}</p>
    </div>
  );
}

function PageFallback() {
  return <div className="h-64 animate-pulse rounded-[20px] bg-sunken" aria-hidden />;
}

export default function App() {
  const status = useStore((s) => s.status);
  const error = useStore((s) => s.error);
  const onboarded = useStore((s) => s.data.settings.onboarded);

  useEffect(() => {
    void useStore.getState().init();
  }, []);

  if (status === 'loading') return <Splash />;
  if (status === 'error') {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        <LogoMark className="size-12" />
        <h1 className="font-display text-[24px] font-semibold">Die Daten konnten nicht geladen werden</h1>
        <p className="max-w-md text-[14px] text-ink-3">{error}</p>
        <Button variant="primary" onClick={() => location.reload()}>
          Neu laden
        </Button>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <ThemeSync />
      <HashRouter>
        {!onboarded ? (
          <Suspense fallback={<Splash />}>
            <Onboarding />
          </Suspense>
        ) : (
          <Routes>
            <Route element={<AppShell />}>
              <Route index element={<Dashboard />} />
              <Route path="noten/*" element={<Suspense fallback={<PageFallback />}><Grades /></Suspense>} />
              <Route path="noten/fach/:id" element={<Suspense fallback={<PageFallback />}><SubjectDetail /></Suspense>} />
              <Route path="stundenplan" element={<Suspense fallback={<PageFallback />}><Timetable /></Suspense>} />
              <Route path="karten" element={<Suspense fallback={<PageFallback />}><YellowCards /></Suspense>} />
              <Route path="joker" element={<Suspense fallback={<PageFallback />}><Jokers /></Suspense>} />
              <Route path="hausaufgaben" element={<Suspense fallback={<PageFallback />}><HomeworkPage /></Suspense>} />
              <Route path="pruefungen" element={<Suspense fallback={<PageFallback />}><Exams /></Suspense>} />
              <Route path="kalender" element={<Suspense fallback={<PageFallback />}><CalendarPage /></Suspense>} />
              <Route path="regeln" element={<Suspense fallback={<PageFallback />}><Rules /></Suspense>} />
              <Route path="statistiken" element={<Suspense fallback={<PageFallback />}><Statistics /></Suspense>} />
              <Route path="ziele" element={<Suspense fallback={<PageFallback />}><Goals /></Suspense>} />
              <Route path="einstellungen" element={<Suspense fallback={<PageFallback />}><SettingsPage /></Suspense>} />
              <Route path="*" element={<Suspense fallback={<PageFallback />}><NotFound /></Suspense>} />
            </Route>
          </Routes>
        )}
      </HashRouter>
    </ErrorBoundary>
  );
}
