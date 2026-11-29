import { Archive, ArchiveRestore, Check, Lock, Pencil, Plus, Target } from 'lucide-react';
import { formatDate, isoTimestampToDate, relativeDay } from '../domain/dates';
import { ACHIEVEMENTS, GOAL_KINDS, goalProgress } from '../domain/goals';
import type { Goal } from '../domain/types';
import { useStore } from '../data/store';
import { setGoalArchived, updateGoalCustom } from '../data/actions';
import { useDerived, useDocumentTitle } from '../lib/hooks';
import { cn } from '../lib/cn';
import { openDialog } from '../components/forms/dialogs';
import { PageHeader } from '../components/layout/AppShell';
import { Badge, Button, Card, EmptyState, IconButton, ProgressRing } from '../components/ui/primitives';
import { Icon } from '../components/ui/icons';

function GoalCard({ goal }: { goal: Goal }) {
  const d = useDerived();
  const p = goalProgress(goal, d.goalContext);
  const achieved = p.achieved || (!p.live && !!goal.achievedAt);
  const kind = GOAL_KINDS.find((k) => k.id === goal.kind);
  return (
    <article className={cn('flex flex-col rounded-[20px] border bg-surface p-5', achieved ? 'border-transparent shadow-[0_0_0_1.5px_var(--c-good)]' : 'border-line', goal.archived && 'opacity-60')}>
      <div className="flex items-start gap-4">
        <ProgressRing value={achieved ? 1 : p.ratio} size={64} stroke={6} color={achieved ? 'var(--c-good)' : undefined} label={`${Math.round(p.ratio * 100)} % erreicht`}>
          {achieved ? <Check className="size-6 text-good" strokeWidth={2.6} aria-hidden /> : <span className="text-[13px] font-bold tnum">{Math.round(p.ratio * 100)}%</span>}
        </ProgressRing>
        <div className="min-w-0 flex-1">
          <h3 className="text-[15.5px] font-semibold leading-snug">{goal.title}</h3>
          <p className="mt-0.5 text-[12.5px] text-ink-3">{kind?.label}{goal.subjectId ? ` · ${d.subjectName(goal.subjectId)}` : ''}</p>
        </div>
        <div className="flex shrink-0 gap-0.5">
          <IconButton icon={Pencil} label="Ziel bearbeiten" size="sm" onClick={() => openDialog({ kind: 'goal', goal })} />
          <IconButton icon={goal.archived ? ArchiveRestore : Archive} label={goal.archived ? 'Reaktivieren' : 'Archivieren'} size="sm" onClick={() => setGoalArchived(goal.id, !goal.archived)} />
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-2 text-[13.5px]">
        <div>
          <dt className="text-ink-3">Aktuell</dt>
          <dd className="text-[18px] font-semibold">{p.current}</dd>
        </div>
        <div>
          <dt className="text-ink-3">Ziel</dt>
          <dd className="text-[18px] font-semibold">{p.target}</dd>
        </div>
      </dl>
      <p className="mt-3 text-[13px] text-ink-2">{p.hint}</p>
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
        {achieved && goal.achievedAt && !p.live && <Badge tone="good">Erreicht am {formatDate(isoTimestampToDate(goal.achievedAt))}</Badge>}
        {p.live && <Badge>wird laufend bewertet</Badge>}
        {goal.deadline && !achieved && <Badge tone={goal.deadline < d.today ? 'warn' : 'neutral'}>Frist {relativeDay(goal.deadline, d.today)}</Badge>}
        {goal.kind === 'custom' && !goal.archived && (
          <span className="ml-auto flex items-center gap-1">
            {[0, 25, 50, 75].map((v) => (
              <Button key={v} size="sm" variant="ghost" onClick={() => updateGoalCustom(goal.id, { customProgress: v, customDone: false })}>
                {v}%
              </Button>
            ))}
            <Button size="sm" variant="soft" icon={Check} onClick={() => updateGoalCustom(goal.id, { customProgress: 100, customDone: true })}>
              Erledigt
            </Button>
          </span>
        )}
      </div>
    </article>
  );
}

export default function Goals() {
  useDocumentTitle('Ziele');
  const data = useStore((s) => s.data);
  const active = data.goals.filter((g) => !g.archived).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const archived = data.goals.filter((g) => g.archived);
  const earned = new Map(data.achievements.map((a) => [a.id, a]));
  return (
    <div>
      <PageHeader
        title="Ziele"
        description="Setze dir eigene Ziele. Der Fortschritt wird automatisch aus deinen echten Daten berechnet – ohne Druck, in deinem Tempo."
        actions={
          <Button variant="primary" icon={Plus} onClick={() => openDialog({ kind: 'goal' })}>
            Ziel hinzufügen
          </Button>
        }
      />
      {active.length ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {active.map((g) => (
            <GoalCard key={g.id} goal={g} />
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState icon={Target} title="Noch keine Ziele" action={<Button variant="primary" icon={Plus} onClick={() => openDialog({ kind: 'goal' })}>Erstes Ziel setzen</Button>}>
            Zum Beispiel: Gesamtdurchschnitt von 2,0 erreichen, Mathematik auf 1,5 verbessern oder 30 Tage ohne gelbe Karte.
          </EmptyState>
        </Card>
      )}

      <section className="mt-8" aria-labelledby="awards">
        <h2 id="awards" className="mb-1 text-[17px] font-semibold">
          Auszeichnungen
        </h2>
        <p className="mb-4 text-[13.5px] text-ink-3">Kleine Meilensteine, die du nebenbei erreichst. Einmal verdient, bleiben sie erhalten.</p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {ACHIEVEMENTS.map((a) => {
            const e = earned.get(a.id);
            return (
              <div key={a.id} className={cn('flex flex-col items-center rounded-[20px] border p-4 text-center', e ? 'border-line bg-surface' : 'border-dashed border-line-strong')}>
                <span className={cn('flex size-12 items-center justify-center rounded-2xl', e ? 'bg-accent-soft text-accent' : 'bg-sunken text-ink-3')}>
                  {e ? <Icon name={a.icon} className="size-6" /> : <Lock className="size-5" aria-hidden />}
                </span>
                <span className={cn('mt-3 text-[13.5px] font-semibold leading-snug', !e && 'text-ink-3')}>{a.title}</span>
                <span className="mt-1 text-[12px] text-ink-3">{e ? `Am ${formatDate(isoTimestampToDate(e.earnedAt))}` : a.description}</span>
              </div>
            );
          })}
        </div>
      </section>

      {archived.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-4 text-[17px] font-semibold">Archiviert</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {archived.map((g) => (
              <GoalCard key={g.id} goal={g} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
