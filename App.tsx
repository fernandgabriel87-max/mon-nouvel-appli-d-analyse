import React, { useState, useEffect } from 'react';
import { Header } from './components/Header';
import { Carousel } from './components/Carousel';
import { PublicationCard } from './components/PublicationCard';
import { Button } from './components/Button';
import { Publication } from './types';
import { generateArchitectureAnalysis, generateSlideImage, fixSlideContent } from './services/geminiService';

const App: React.FC = () => {
  const [view, setView] = useState<'home' | 'history' | 'editor'>('home');
  const [loading, setLoading] = useState(false);
  const [currentPub, setCurrentPub] = useState<Publication | null>(null);
  const [history, setHistory] = useState<Publication[]>([]);
  const [loadingStage, setLoadingStage] = useState<string>('');
  const [customTopic, setCustomTopic] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  
  // New state for mode selection
  const [category, setCategory] = useState<'architecture' | 'news'>('architecture');

  // Load history from local storage on mount
  useEffect(() => {
    const saved = localStorage.getItem('archi_history');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        // Ensure backward compatibility by adding default category if missing
        const fixedHistory = parsed.map((p: any) => ({
          ...p,
          category: p.category || 'architecture'
        }));
        setHistory(fixedHistory);
      } catch (e) {
        console.error("Failed to parse history", e);
      }
    }
  }, []);

  const saveToHistory = (pub: Publication) => {
    const updatedHistory = [pub, ...history.filter(h => h.id !== pub.id)];
    setHistory(updatedHistory);
    try {
      localStorage.setItem('archi_history', JSON.stringify(updatedHistory));
    } catch (e) {
      console.warn("Storage quota exceeded, removing oldest items");
      const truncated = updatedHistory.slice(0, 5);
      setHistory(truncated);
      localStorage.setItem('archi_history', JSON.stringify(truncated));
    }
  };

  const handleGenerate = async (region: 'africa' | 'world' | 'random') => {
    setLoading(true);
    setLoadingStage(category === 'architecture' 
      ? 'Recherche de faits architecturaux...' 
      : 'Investigation sur les faits divers réels...');
    
    try {
      // 1. Generate Text with Grounding (Real Search)
      const analysisData = await generateArchitectureAnalysis(region, customTopic, category);
      
      const newPub: Publication = {
        id: crypto.randomUUID(),
        createdAt: Date.now(),
        ...analysisData,
        slides: analysisData.slides.map(s => ({ ...s, imageUrl: '' }))
      };
      
      setCurrentPub(newPub);
      setView('editor');
      setLoadingStage('Génération des visuels (Preuves & Reconstitutions)...');

      // 2. Generate Images Concurrently
      const imagePromises = newPub.slides.map(async (slide, index) => {
         const base64Image = await generateSlideImage(slide.imagePrompt);
         return { index, imageUrl: base64Image };
      });

      const results = await Promise.all(imagePromises);
      
      const slidesWithImages = [...newPub.slides];
      results.forEach(res => {
        slidesWithImages[res.index].imageUrl = res.imageUrl;
      });

      const completedPub = { ...newPub, slides: slidesWithImages };
      setCurrentPub(completedPub);
      saveToHistory(completedPub);

    } catch (error) {
      console.error(error);
      alert("Erreur lors de la génération. Vérifiez votre connexion. " + error);
      setView('home');
    } finally {
      setLoading(false);
      setLoadingStage('');
    }
  };

  const handleUpdatePub = (updated: Publication) => {
    setCurrentPub(updated);
    saveToHistory(updated);
  };

  const handleRegenerateImage = async (slideIndex: number) => {
    if (!currentPub) return;
    const slide = currentPub.slides[slideIndex];
    const newImageUrl = await generateSlideImage(slide.imagePrompt);
    const updatedSlides = [...currentPub.slides];
    updatedSlides[slideIndex] = { ...slide, imageUrl: newImageUrl };
    const updatedPub = { ...currentPub, slides: updatedSlides };
    handleUpdatePub(updatedPub);
  };

  const handleFixText = async (slideIndex: number) => {
    if (!currentPub) return;
    const slide = currentPub.slides[slideIndex];
    const newContent = await fixSlideContent(currentPub.workName, slide.title, slide.content);
    const updatedSlides = [...currentPub.slides];
    updatedSlides[slideIndex] = { ...slide, content: newContent };
    const updatedPub = { ...currentPub, slides: updatedSlides };
    handleUpdatePub(updatedPub);
  };

  const handleUploadImage = (slideIndex: number, file: File) => {
    if (!currentPub) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result as string;
      if (result) {
         const slide = currentPub.slides[slideIndex];
         const updatedSlides = [...currentPub.slides];
         updatedSlides[slideIndex] = { ...slide, imageUrl: result };
         const updatedPub = { ...currentPub, slides: updatedSlides };
         handleUpdatePub(updatedPub);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="min-h-screen flex flex-col font-sans text-archi-black bg-[#f4f1ea]">
      <Header currentView={view} setView={setView} />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 py-8">
        
        {/* VIEW: HOME / GENERATOR */}
        {view === 'home' && (
          <div className="max-w-2xl mx-auto text-center space-y-8 py-8 animate-fade-in">
            <div className="space-y-4">
              <h2 className="text-4xl md:text-5xl font-serif font-bold text-archi-black tracking-tight">
                L'IA au service du Réel.
              </h2>
              <p className="text-lg text-stone-600 max-w-lg mx-auto leading-relaxed">
                Générez des analyses visuelles authentiques. Architecture ou Faits Divers, le contenu est vérifié et prêt à partager.
              </p>
            </div>

            {/* CATEGORY SWITCHER */}
            <div className="flex justify-center mb-8">
              <div className="bg-stone-200 p-1 rounded-full flex gap-1">
                <button 
                  onClick={() => setCategory('architecture')}
                  className={`px-6 py-2 rounded-full font-bold transition-all ${category === 'architecture' ? 'bg-white shadow-md text-archi-black' : 'text-stone-500 hover:text-stone-700'}`}
                >
                  🏛️ Architecture
                </button>
                <button 
                  onClick={() => setCategory('news')}
                  className={`px-6 py-2 rounded-full font-bold transition-all ${category === 'news' ? 'bg-white shadow-md text-red-700' : 'text-stone-500 hover:text-stone-700'}`}
                >
                  📰 Faits Divers
                </button>
              </div>
            </div>

            <div className="bg-white p-8 rounded-2xl shadow-sm border border-stone-200 space-y-6">
              <div className="flex flex-col gap-3 text-left">
                <label className="text-sm font-bold text-archi-accent uppercase tracking-widest flex items-center gap-2">
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
                    <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
                  </svg>
                  {category === 'architecture' ? 'Sujet Architectural' : 'Fait Divers / Histoire'}
                </label>
                <div className="relative">
                  <input 
                    type="text" 
                    placeholder={category === 'architecture' ? "ex: Le Corbusier, Villa Savoye..." : "ex: Disparition mystérieuse, Vol de la Joconde..."}
                    className="w-full bg-stone-50 border border-stone-200 rounded-lg p-4 focus:outline-none focus:ring-2 focus:ring-archi-black transition-all font-serif text-lg"
                    value={customTopic}
                    onChange={(e) => setCustomTopic(e.target.value)}
                  />
                  {customTopic && (
                    <button 
                      onClick={() => handleGenerate('random')} 
                      disabled={loading}
                      className="absolute right-2 top-1/2 -translate-y-1/2 bg-archi-black text-white px-4 py-1.5 rounded-md text-sm font-medium hover:bg-stone-700 transition-colors"
                    >
                      Lancer
                    </button>
                  )}
                </div>
              </div>

              <div className={`grid grid-cols-1 sm:grid-cols-2 gap-4 transition-opacity duration-300 ${customTopic ? 'opacity-50 pointer-events-none' : 'opacity-100'}`}>
                <Button 
                  onClick={() => handleGenerate('africa')} 
                  loading={loading}
                  className="w-full"
                >
                  🌍 Focus Afrique
                </Button>
                <Button 
                  onClick={() => handleGenerate('world')} 
                  variant="outline"
                  loading={loading}
                  className="w-full"
                >
                  🌐 Focus Monde
                </Button>
              </div>
               
              {!customTopic && (
                 <div className="flex justify-center pt-2">
                  <button 
                    onClick={() => handleGenerate('random')}
                    disabled={loading}
                    className="text-sm text-archi-accent font-medium hover:underline disabled:opacity-50"
                  >
                    🎲 Surprends-moi (Aléatoire)
                  </button>
                 </div>
              )}
            </div>

            {loading && (
              <div className="text-archi-accent font-medium animate-pulse flex flex-col items-center gap-2">
                <svg className="animate-spin h-6 w-6" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                {loadingStage}
              </div>
            )}
          </div>
        )}

        {/* VIEW: EDITOR / PREVIEW */}
        {view === 'editor' && currentPub && (
          <div className="animate-fade-in-up">
            <div className="flex flex-col md:flex-row justify-between items-center mb-8 gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className={`px-2 py-0.5 text-xs font-bold uppercase rounded ${currentPub.category === 'news' ? 'bg-red-100 text-red-800' : 'bg-stone-200 text-stone-700'}`}>
                    {currentPub.category === 'news' ? 'Fait Divers' : 'Architecture'}
                  </span>
                  <span className="text-stone-400 text-sm">{new Date(currentPub.createdAt).toLocaleDateString()}</span>
                </div>
                <h2 className="text-2xl font-serif font-bold">{currentPub.workName}</h2>
                <p className="text-stone-500">
                   {currentPub.category === 'news' ? `Source/Clé : ${currentPub.architect}` : `${currentPub.architect}, ${currentPub.year}`} — {currentPub.location}
                </p>
              </div>
              <div className="flex gap-3">
                 <button 
                  onClick={() => setIsEditing(!isEditing)}
                  className={`px-4 py-2 rounded-full text-sm font-bold transition-colors ${isEditing ? 'bg-archi-accent text-white' : 'bg-stone-200 text-stone-600 hover:bg-stone-300'}`}
                 >
                   {isEditing ? 'Terminer' : 'Modifier le texte'}
                 </button>
              </div>
            </div>

            <Carousel 
              publication={currentPub} 
              onEdit={handleUpdatePub} 
              onRegenerateImage={handleRegenerateImage}
              onFixText={handleFixText}
              onUploadImage={handleUploadImage}
              isEditing={isEditing}
            />
            
            <div className="max-w-lg mx-auto mt-8 text-center">
              <div className="grid grid-cols-2 gap-4">
                 <Button onClick={() => { setCustomTopic(''); setView('home'); }} variant="outline">Nouveau sujet</Button>
                 <Button onClick={() => setView('history')} variant="primary">Archives</Button>
              </div>
            </div>
          </div>
        )}

        {/* VIEW: HISTORY */}
        {view === 'history' && (
          <div className="animate-fade-in">
             <div className="flex justify-between items-end mb-8 border-b border-stone-200 pb-4">
                <h2 className="text-3xl font-serif font-bold">Archives</h2>
                <div className="flex gap-4 items-center">
                  <div className="text-sm font-medium text-stone-500">
                    {history.filter(h => h.category === 'news').length} Faits Divers • {history.filter(h => h.category !== 'news').length} Archi
                  </div>
                </div>
             </div>

             {history.length === 0 ? (
               <div className="text-center py-20 bg-white rounded-xl border border-dashed border-stone-300">
                 <p className="text-stone-400 mb-6 text-lg">Aucune archive pour le moment.</p>
                 <Button onClick={() => setView('home')}>Créer du contenu</Button>
               </div>
             ) : (
               <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
                 {history.map(pub => (
                   <PublicationCard 
                     key={pub.id} 
                     pub={pub} 
                     onClick={() => {
                       setCurrentPub(pub);
                       setView('editor');
                       setIsEditing(false);
                     }} 
                   />
                 ))}
               </div>
             )}
          </div>
        )}

      </main>
      
      <footer className="py-8 text-center text-stone-400 text-sm">
        <p>&copy; {new Date().getFullYear()} ArchiDigest AI. Powered by Google Gemini.</p>
      </footer>
    </div>
  );
};

export default App;