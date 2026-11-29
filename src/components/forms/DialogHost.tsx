import { CalendarPlus, ClipboardList, GraduationCap, NotebookPen, RectangleVertical, FileText } from 'lucide-react';
import { useDialogs, type DialogRequest } from './dialogs';
import { GradeFormDialog } from './GradeForm';
import { CardFormDialog, RemovalDialog } from './CardForms';
import { ExamDetailDialog, ExamFormDialog, HomeworkFormDialog, JokerFormDialog } from './PlannerForms';
import { EventFormDialog, GoalFormDialog, HolidayFormDialog, LessonChangeDialog, LessonFormDialog, PeriodFormDialog, SubjectFormDialog } from './MiscForms';
import { Dialog } from '../ui/Dialog';

function QuickAddDialog({ onClose }: { onClose: () => void }) {
  const open = useDialogs((s) => s.open);
  const go = (req: DialogRequest) => {
    onClose();
    setTimeout(() => open(req), 0);
  };
  const items = [
    { label: 'Note', hint: 'Eine erhaltene Note eintragen', icon: GraduationCap, req: { kind: 'grade' } as DialogRequest },
    { label: 'Gelbe Karte', hint: 'Einen Regelverstoß dokumentieren', icon: RectangleVertical, req: { kind: 'card' } as DialogRequest },
    { label: 'Hausaufgabe', hint: 'Aufgabe mit Abgabedatum', icon: NotebookPen, req: { kind: 'homework' } as DialogRequest },
    { label: 'Test', hint: 'Anstehenden Test planen', icon: ClipboardList, req: { kind: 'exam', defaults: { type: 'test' } } as DialogRequest },
    { label: 'Klassenarbeit', hint: 'Anstehende Klassenarbeit planen', icon: FileText, req: { kind: 'exam', defaults: { type: 'klassenarbeit' } } as DialogRequest },
    { label: 'Termin', hint: 'Termin oder Erinnerung', icon: CalendarPlus, req: { kind: 'event' } as DialogRequest },
  ];
  return (
    <Dialog open onClose={onClose} title="Schnell eintragen" size="md">
      <div className="grid grid-cols-2 gap-2 pb-1">
        {items.map((it) => (
          <button
            key={it.label}
            type="button"
            onClick={() => go(it.req)}
            className="flex flex-col items-start gap-2 rounded-2xl border border-line bg-surface p-4 text-left transition-[border-color,background-color,transform] hover:border-line-strong hover:bg-raised active:scale-[0.98]"
          >
            <span className="flex size-9 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <it.icon className="size-[18px]" strokeWidth={2} aria-hidden />
            </span>
            <span>
              <span className="block text-[15px] font-semibold text-ink">{it.label}</span>
              <span className="block text-[12.5px] text-ink-3">{it.hint}</span>
            </span>
          </button>
        ))}
      </div>
    </Dialog>
  );
}

/** Rendert alle geöffneten Dialoge (gestapelt). */
export function DialogHost() {
  const stack = useDialogs((s) => s.stack);
  const close = useDialogs((s) => s.close);
  return (
    <>
      {stack.map((req, i) => {
        const key = `${req.kind}-${i}`;
        switch (req.kind) {
          case 'grade':
            return <GradeFormDialog key={key} grade={req.grade} defaults={req.defaults} onClose={close} />;
          case 'card':
            return <CardFormDialog key={key} card={req.card} onClose={close} />;
          case 'removal':
            return <RemovalDialog key={key} holidayId={req.holidayId} onClose={close} />;
          case 'homework':
            return <HomeworkFormDialog key={key} homework={req.homework} defaults={req.defaults} onClose={close} />;
          case 'exam':
            return <ExamFormDialog key={key} exam={req.exam} defaults={req.defaults} onClose={close} />;
          case 'examDetail':
            return <ExamDetailDialog key={key} examId={req.examId} onClose={close} />;
          case 'joker':
            return <JokerFormDialog key={key} usage={req.usage} type={req.type} examId={req.examId} onClose={close} />;
          case 'event':
            return <EventFormDialog key={key} event={req.event} defaults={req.defaults} onClose={close} />;
          case 'subject':
            return <SubjectFormDialog key={key} subject={req.subject} onClose={close} />;
          case 'goal':
            return <GoalFormDialog key={key} goal={req.goal} defaults={req.defaults} onClose={close} />;
          case 'lesson':
            return <LessonFormDialog key={key} lesson={req.lesson} defaults={req.defaults} onClose={close} />;
          case 'change':
            return <LessonChangeDialog key={key} change={req.change} defaults={req.defaults} onClose={close} />;
          case 'holiday':
            return <HolidayFormDialog key={key} holiday={req.holiday} onClose={close} />;
          case 'period':
            return <PeriodFormDialog key={key} period={req.period} onClose={close} />;
          case 'quickAdd':
            return <QuickAddDialog key={key} onClose={close} />;
          default:
            return null;
        }
      })}
    </>
  );
}
