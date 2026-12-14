import { useEffect, useState } from 'react';
import { AppPage, Navbar } from './components/Navbar';
import { HomePage } from './components/HomePage';
import { StudioPage } from './components/StudioPage';
import { GalleryPage } from './components/GalleryPage';
import { DecodedImageData } from './engine/exif';
import { ConversionSettings, ThemeMode } from './types/ascii';
import { measureMonospaceAspect } from './utils/exportHelpers';

function getInitialPage(): AppPage {
  if (typeof window === 'undefined') return 'home';
  const params = new URLSearchParams(window.location.search);
  const view = params.get('view');
  if (view === 'studio' || view === 'gallery' || view === 'home') {
    return view;
  }
  if (params.get('autostart') === '1') {
    return 'studio';
  }
  return 'home';
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>('dark');
  const [page, setPage] = useState<AppPage>(getInitialPage);
  const [charAspect, setCharAspect] = useState<number>(0.6);
  const [studioSource, setStudioSource] = useState<{
    decoded: DecodedImageData;
    title: string;
    suggestedSettings?: Partial<ConversionSettings>;
  } | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  useEffect(() => {
    // Measure actual monospace glyph advance ratio once fonts load
    const updateAspect = () => {
      setCharAspect(measureMonospaceAspect());
    };
    updateAspect();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(updateAspect).catch(() => {});
    }
  }, []);

  const handleOpenInStudio = (
    decoded: DecodedImageData,
    title: string,
    suggestedSettings?: Partial<ConversionSettings>
  ) => {
    setStudioSource({ decoded, title, suggestedSettings });
    setPage('studio');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-neutral-950 dark:bg-[#050505] dark:text-neutral-100">
      <Navbar
        currentPage={page}
        onNavigate={(nextPage) => {
          setPage(nextPage);
          window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
        }}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
      />

      {page === 'home' && (
        <HomePage
          theme={theme}
          onConvertImage={() => setPage('studio')}
          onExploreGallery={() => setPage('gallery')}
        />
      )}

      {page === 'studio' && (
        <StudioPage
          theme={theme}
          charAspect={charAspect}
          initialSource={studioSource}
        />
      )}

      {page === 'gallery' && (
        <GalleryPage
          theme={theme}
          charAspect={charAspect}
          onOpenInStudio={handleOpenInStudio}
        />
      )}
    </div>
  );
}
