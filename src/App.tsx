import { useState, useEffect } from 'react';
import { HashRouter, Routes, Route } from 'react-router-dom';
import { YouTubeEmbed } from './components/music/YouTubeEmbed';
import { useMusicStore } from './store/useMusicStore';

// Lazy-load heavy modules to prevent module-level Worker crashes from blocking React mount
const LazyDashboard = () => {
  const [Dashboard, setDashboard] = useState<React.FC | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    import('./components/dashboard/Dashboard')
      .then((mod) => setDashboard(() => mod.Dashboard))
      .catch((err) => setError(err.message));
  }, []);

  if (error) {
    return (
      <div className="min-h-screen bg-black text-red-500 flex items-center justify-center p-8">
        <div className="max-w-xl">
          <h1 className="text-2xl font-bold mb-4">Module Load Error</h1>
          <pre className="text-sm text-red-300 bg-zinc-900 p-4 rounded-lg overflow-auto">{error}</pre>
        </div>
      </div>
    );
  }

  if (!Dashboard) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#646cff] to-purple-600 flex items-center justify-center shadow-xl animate-pulse">
            <span className="text-white font-black text-2xl">VR</span>
          </div>
          <p className="text-zinc-500 text-sm font-medium">Initialisation...</p>
        </div>
      </div>
    );
  }

  return <Dashboard />;
};

const LazyReaderPage = () => {
  const [ReaderPage, setReaderPage] = useState<React.FC | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    import('./pages/ReaderPage')
      .then((mod) => setReaderPage(() => mod.ReaderPage))
      .catch((err) => setError(err.message || 'Failed to load module'));
  }, []);

  if (error) {
    return (
      <div className="min-h-screen bg-black flex flex-col items-center justify-center p-8 z-[999] relative">
        <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 rounded-3xl p-8 text-center shadow-2xl">
          <div className="w-16 h-16 rounded-full bg-red-500/20 text-red-500 flex items-center justify-center mx-auto mb-6">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <h2 className="text-xl font-bold text-white mb-2">Erreur de chargement</h2>
          <p className="text-zinc-400 text-sm mb-6">
            Impossible de charger le lecteur. Si vous venez de mettre à jour l'application, veuillez rafraîchir la page.
          </p>
          <div className="p-3 bg-black rounded-xl overflow-x-auto text-left mb-6 border border-zinc-800">
            <code className="text-xs text-red-400 whitespace-pre-wrap font-mono">{error}</code>
          </div>
          <button 
            onClick={() => window.location.reload()} 
            className="w-full py-3 bg-accent hover:bg-accent/90 text-white rounded-xl font-bold transition-all"
          >
            Rafraîchir la page
          </button>
        </div>
      </div>
    );
  }

  if (!ReaderPage) return null;
  return <ReaderPage />;
};

const LazyLibraryPage = () => {
  const [LibraryPage, setLibraryPage] = useState<React.FC | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    import('./pages/LibraryPage')
      .then((mod) => setLibraryPage(() => mod.LibraryPage))
      .catch((err) => setError(err.message));
  }, []);

  if (error) {
    return (
      <div className="min-h-screen bg-black text-red-500 flex items-center justify-center p-8">
        <div className="max-w-xl">
          <h1 className="text-2xl font-bold mb-4">Module Load Error</h1>
          <pre className="text-sm text-red-300 bg-zinc-900 p-4 rounded-lg overflow-auto">{error}</pre>
        </div>
      </div>
    );
  }

  if (!LibraryPage) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#646cff] to-purple-600 flex items-center justify-center shadow-xl animate-pulse">
            <span className="text-white font-black text-2xl">VR</span>
          </div>
          <p className="text-zinc-500 text-sm font-medium">Chargement de la bibliothèque...</p>
        </div>
      </div>
    );
  }

  return <LibraryPage />;
};

function App() {
  useEffect(() => {
    import('./services/SecureKeyStorage').then(({ loadGeminiApiKey }) => {
      loadGeminiApiKey().then((key) => {
        if (key) {
          useMusicStore.getState().updateProfile({ geminiApiKey: key });
        }
      });
    });
  }, []);

  return (
    <HashRouter>
      <YouTubeEmbed />
      <Routes>
        <Route path="/" element={<LazyDashboard />} />
        <Route path="/library" element={<LazyLibraryPage />} />
        <Route path="/reader" element={<LazyReaderPage />} />
      </Routes>
    </HashRouter>
  );
}

export default App;
