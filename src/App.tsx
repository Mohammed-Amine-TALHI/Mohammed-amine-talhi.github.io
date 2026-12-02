import { lazy, Suspense, useEffect, useState, startTransition } from 'react';
import Nav from './components/Nav';
import Hero from './components/Hero';
import SectionLoading from './components/SectionLoading';
import ThemeToggle from './components/ThemeToggle';
import { ThemeProvider } from './lib/theme';
import { DocViewerProvider } from './components/DocViewer';

/**
 * The admin panel is imported lazily AND behind `import.meta.env.DEV`.
 * In a production build Vite statically resolves DEV to `false`, so the whole
 * admin chunk is tree-shaken away — it never reaches GitHub Pages.
 */
/* Everything below the hero lives in its own chunk. They all start downloading
   at the first render (not on scroll), in parallel with the hero painting, so
   the first screen needs far less JavaScript and the rest follows within a
   moment. Each keeps a tall placeholder so the page doesn't jump when it lands. */
const About = lazy(() => import('./components/About'));
const Projects = lazy(() => import('./components/Projects'));
const SkillsSection = lazy(() => import('./components/SkillsSection'));
const Graduation = lazy(() => import('./components/Graduation'));
const Leadership = lazy(() => import('./components/Leadership'));
const Contact = lazy(() => import('./components/Contact'));

const Background = lazy(() => import('./components/Background'));

// Paint the foreground before initializing decorative WebGL and SVG scenery.
function DeferredBackground() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let idle: number | undefined;
    let timer: number | undefined;
    let secondFrame = 0;
    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => {
        const show = () => startTransition(() => setReady(true));
        if (typeof window.requestIdleCallback === 'function') idle = window.requestIdleCallback(show, { timeout: 1500 });
        else timer = window.setTimeout(show, 0);
      });
    });
    return () => {
      cancelAnimationFrame(firstFrame);
      cancelAnimationFrame(secondFrame);
      if (idle !== undefined) window.cancelIdleCallback(idle);
      window.clearTimeout(timer);
    };
  }, []);
  return ready ? <Suspense fallback={null}><Background /></Suspense> : null;
}

/** A link like /#projects must still land once that section's chunk has arrived. */
function useDeferredHashScroll(hash: string) {
  useEffect(() => {
    let id: string;
    try { id = decodeURIComponent(hash.slice(1)); } catch { return; }
    if (!id || id.startsWith('/')) return;
    const observer = new MutationObserver(scrollWhenReady);
    function scrollWhenReady() {
      const el = document.getElementById(id);
      // wait for the real section, not its placeholder
      if (el && el.getAttribute('aria-busy') !== 'true') {
        observer.disconnect();
        el.scrollIntoView({ behavior: 'instant' as ScrollBehavior });
      }
    }
    // No six-second cutoff: a slow connection can take longer to load a chunk.
    observer.observe(document.getElementById('root')!, { childList: true, subtree: true });
    scrollWhenReady();
    return () => observer.disconnect();
  }, [hash]);
}

const AdminApp = import.meta.env.DEV ? lazy(() => import('./admin/AdminApp')) : null;

function useHashRoute() {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const onChange = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return hash;
}

export default function App() {
  const hash = useHashRoute();
  useDeferredHashScroll(hash);
  const path = window.location.pathname.replace(/\/+$/, '') || '/';

  // iOS removes URL fragments when it creates a Home Screen web clip. Keep the
  // old hash route for bookmarks, but give the installable admin a real path.
  if (AdminApp && (path === '/admin' || hash.startsWith('#/admin'))) {
    // the admin is always dark — it is a tool, not part of the site's look
    document.documentElement.dataset.theme = 'dark';
    return (
      <Suspense fallback={<div className="grid min-h-screen place-items-center text-zinc-500">Loading admin…</div>}>
        <AdminApp />
      </Suspense>
    );
  }

  return (
    <ThemeProvider>
    <DocViewerProvider>
    <div className="relative min-h-screen overflow-x-hidden">
      <DeferredBackground />
      <Nav />
      <main className="relative z-10">
        <Hero />
        <Suspense fallback={<SectionLoading id="about" />}>
          <About />
        </Suspense>
        <Suspense fallback={<SectionLoading id="projects" />}>
          <Projects />
        </Suspense>
        <Suspense fallback={<SectionLoading id="skills" />}>
          <SkillsSection />
        </Suspense>
        <Suspense fallback={<SectionLoading id="graduation" />}>
          <Graduation />
        </Suspense>
        <Suspense fallback={<SectionLoading id="leadership" />}>
          <Leadership />
        </Suspense>
        <Suspense fallback={<SectionLoading id="contact" />}>
          <Contact />
        </Suspense>
      </main>
      <ThemeToggle />
    </div>
    </DocViewerProvider>
    </ThemeProvider>
  );
}
