import { create } from 'zustand';
import type { CalendarEvent, Exam, Goal, Grade, Holiday, Homework, JokerType, JokerUsage, Lesson, LessonChange, Period, Subject, YellowCard } from '../../domain/types';
import type { ExamDraft, GoalDraft, GradeDraft, HomeworkDraft, EventDraft } from '../../data/actions';

export type DialogRequest =
  | { kind: 'grade'; grade?: Grade; defaults?: Partial<GradeDraft> }
  | { kind: 'card'; card?: YellowCard }
  | { kind: 'removal'; holidayId: string }
  | { kind: 'homework'; homework?: Homework; defaults?: Partial<HomeworkDraft> }
  | { kind: 'exam'; exam?: Exam; defaults?: Partial<ExamDraft> }
  | { kind: 'examDetail'; examId: string }
  | { kind: 'joker'; usage?: JokerUsage; type?: JokerType; examId?: string }
  | { kind: 'event'; event?: CalendarEvent; defaults?: Partial<EventDraft> }
  | { kind: 'subject'; subject?: Subject }
  | { kind: 'goal'; goal?: Goal; defaults?: Partial<GoalDraft> }
  | { kind: 'lesson'; lesson?: Lesson; defaults?: Partial<Lesson> }
  | { kind: 'change'; change?: LessonChange; defaults?: Partial<LessonChange> }
  | { kind: 'holiday'; holiday?: Holiday }
  | { kind: 'period'; period?: Period }
  | { kind: 'quickAdd' };

interface DialogState {
  stack: DialogRequest[];
  open: (req: DialogRequest) => void;
  close: () => void;
  closeAll: () => void;
}

export const useDialogs = create<DialogState>((set) => ({
  stack: [],
  open: (req) => set((s) => ({ stack: [...s.stack, req] })),
  close: () => set((s) => ({ stack: s.stack.slice(0, -1) })),
  closeAll: () => set({ stack: [] }),
}));

export const openDialog = (req: DialogRequest) => useDialogs.getState().open(req);
