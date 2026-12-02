import { useLang } from '../lib/i18n';

const labels = {
  about: { en: 'Experience & education', fr: 'Expérience & formation' },
  projects: { en: 'Projects', fr: 'Projets' },
  skills: { en: 'Skills', fr: 'Compétences' },
  graduation: { en: 'Graduation', fr: 'Cérémonie' },
  leadership: { en: 'Leadership', fr: 'Engagement' },
  contact: { en: 'Contact', fr: 'Contact' },
};

/** Visible feedback while a section chunk downloads; no artificial delay. */
export default function SectionLoading({ id }: { id: keyof typeof labels }) {
  const { lang } = useLang();
  return (
    <section id={id} aria-busy="true" aria-label={labels[id][lang]} className="min-h-[60vh] scroll-mt-24 px-5 py-24 sm:px-8">
      <div className="mx-auto max-w-6xl">
        <p role="status" className="mb-8 flex items-center gap-3 text-base text-zinc-400">
          <span aria-hidden="true" className="h-2 w-2 rounded-full bg-accent-500 motion-safe:animate-pulse" />
          {labels[id][lang]} · {lang === 'fr' ? 'Chargement…' : 'Loading…'}
        </p>
        <div aria-hidden="true" className="grid gap-5 sm:grid-cols-3 motion-safe:animate-pulse">
          {[0, 1, 2].map((i) => (
            <div key={i} className="rounded-2xl border border-line bg-ink-900 p-6">
              <div className="mb-6 h-24 rounded-lg bg-ink-800" />
              <div className="mb-3 h-3 w-3/4 rounded bg-ink-700" />
              <div className="h-3 w-1/2 rounded bg-ink-800" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
