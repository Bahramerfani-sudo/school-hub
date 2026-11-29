import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { EmptyState } from '../components/ui/primitives';

export default function NotFound() {
  return (
    <EmptyState icon={Compass} title="Diese Seite gibt es nicht" action={<Link to="/" className="inline-flex h-10 items-center rounded-xl bg-accent px-4 font-semibold text-accent-ink">Zum Dashboard</Link>}>
      Vielleicht hat sich die Adresse geändert.
    </EmptyState>
  );
}
