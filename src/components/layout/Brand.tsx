import type { Settings } from '../../domain/types';
import { cn } from '../../lib/cn';

/** Bildmarke: ein Stundenplan-Raster, in dem der aktuelle Block leuchtet. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-8', className)} aria-hidden>
      <rect width="32" height="32" rx="9" fill="var(--c-ink)" />
      <rect x="7" y="7" width="7.5" height="5" rx="1.6" fill="var(--c-page)" opacity="0.38" />
      <rect x="17.5" y="7" width="7.5" height="5" rx="1.6" fill="var(--c-page)" opacity="0.38" />
      <rect x="7" y="13.5" width="7.5" height="5" rx="1.6" fill="var(--c-page)" opacity="0.38" />
      <rect x="17.5" y="13.5" width="7.5" height="5" rx="1.6" fill="var(--c-accent)" />
      <rect x="7" y="20" width="7.5" height="5" rx="1.6" fill="var(--c-page)" opacity="0.38" />
      <rect x="17.5" y="20" width="7.5" height="5" rx="1.6" fill="var(--c-page)" opacity="0.38" />
    </svg>
  );
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'SH';
  return (parts[0][0] + (parts[1]?.[0] ?? '')).toUpperCase();
}

export function Avatar({ profile, size = 36, className }: { profile: Settings['profile']; size?: number; className?: string }) {
  const { avatar, name } = profile;
  const style = { width: size, height: size, fontSize: size * 0.4 };
  if (avatar.kind === 'image' && avatar.value) {
    return <img src={avatar.value} alt="" className={cn('shrink-0 rounded-full object-cover', className)} style={style} />;
  }
  return (
    <span className={cn('inline-flex shrink-0 select-none items-center justify-center rounded-full bg-accent-soft font-semibold text-accent', className)} style={style} aria-hidden>
      {avatar.kind === 'emoji' && avatar.value ? <span style={{ fontSize: size * 0.55 }}>{avatar.value}</span> : initialsOf(name)}
    </span>
  );
}
