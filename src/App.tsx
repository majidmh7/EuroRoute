import { useEffect, useState, useCallback } from 'react';
import { useGameLogic } from './hooks/useGameLogic';
import type { City, GameMode } from './hooks/useGameLogic';
import { GameMap } from './components/Map';
import { CitySearch } from './components/Search';
import { MapPin, Flag, Compass, Zap, RefreshCw, AlertTriangle, Share2, CheckCircle, Lightbulb, Settings, X, ShieldAlert, ChevronUp, ChevronDown, Ruler, EyeOff, Eye } from 'lucide-react';

function App() {
  const {
    targetCity,
    currentCity,
    status,
    path,
    pathGeometries,
    totalDistanceKm,
    discoveredCities,
    allCities,
    fuel,
    settings,
    startGame,
    makeGuess,
    getHint,
    getOptimalPath,
    getOptimalDistanceKm,
    getDistanceToTarget,
    getBearingToTarget
  } = useGameLogic();

  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [showOptimal, setShowOptimal] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [showHud, setShowHud] = useState(true);

  useEffect(() => {
    startGame();
    setShowOptimal(false);
    setHint(null);
    setIsMinimized(false);
  }, [startGame]);

  const handleGuess = useCallback(async (selectedCity: City) => {
    if (settings.avoidBigCities && (selectedCity.pop || 0) > settings.maxPopulation) {
       setError(`${selectedCity.name} is too big! population > ${(settings.maxPopulation/1000000).toFixed(1)}M`);
       setTimeout(() => setError(null), 3000);
       return;
    }

    const success = await makeGuess(selectedCity.id, selectedCity);
    if (!success) {
      const [lat1, lon1] = currentCity?.coords || [0, 0];
      const [lat2, lon2] = selectedCity.coords;
      const R = 6371;
      const dLat = (lat2 - lat1) * Math.PI / 180;
      const dLon = (lon2 - lon1) * Math.PI / 180;
      const a = Math.sin(dLat/2) * Math.sin(dLat/2) + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon/2) * Math.sin(dLon/2);
      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
      const dist = Math.round(R * c);

      if (settings.limitJumpDistance && dist > settings.maxJumpKm) {
        setError(`${selectedCity.name} is too far! (${dist}km > ${settings.maxJumpKm}km limit)`);
      } else {
        setError(`No direct road to ${selectedCity.name}!`);
      }
      setTimeout(() => setError(null), 3000);
    } else {
      setHint(null);
    }
  }, [makeGuess, settings, currentCity]);

  const handleHint = () => {
    if (fuel < 2 && settings.mode !== 'zen') {
      setError("Not enough fuel for a hint!");
      setTimeout(() => setError(null), 2000);
      return;
    }
    const hintCity = getHint();
    if (hintCity) {
      setHint(`Try going to ${hintCity.name}`);
    }
  };

  const shareResult = () => {
    const steps = path.length - 1;
    const emojiPath = path.map(() => '📍').join(' ➡️ ');
    const modeText = settings.mode.toUpperCase();
    const text = `EuroRoute 🇪🇺 [${modeText}]\n\nDistance: ${totalDistanceKm}km in ${steps} steps!\n\n${emojiPath}\n\nCan you beat my route? #EuroRoute`;
    navigator.clipboard.writeText(text);
    alert('Result copied to clipboard!');
  };

  const distanceToTarget = getDistanceToTarget();
  const bearing = getBearingToTarget();
  const optimalPathIds = getOptimalPath();
  const optimalCities = optimalPathIds.map(id => allCities.find(c => c.id === id)?.name || id).filter(Boolean);

  return (
    <div className="h-[100dvh] w-screen bg-black text-white flex flex-col overflow-hidden font-sans select-none">
      {error && (
        <div className="fixed top-20 left-4 right-4 z-[3000] md:left-1/2 md:-translate-x-1/2 md:w-auto bg-red-600 px-6 py-3 rounded-2xl shadow-2xl animate-bounce flex items-center justify-center gap-2 border-2 border-red-400 text-sm md:text-base whitespace-normal text-center">
          <AlertTriangle size={20} className="shrink-0" />
          <span className="font-bold">{error}</span>
        </div>
      )}

      {hint && (
        <div className="fixed top-20 left-4 right-4 z-[3000] md:left-1/2 md:-translate-x-1/2 md:w-auto bg-purple-600 px-6 py-3 rounded-2xl shadow-2xl flex items-center justify-center gap-2 border-2 border-purple-400 text-sm md:text-base text-center">
          <Lightbulb size={20} className="text-yellow-300 shrink-0" />
          <span className="font-bold">{hint}</span>
        </div>
      )}

      {showSettings && (
        <div className="fixed inset-0 z-[4000] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-zinc-900 border-2 border-zinc-800 p-6 md:p-8 rounded-3xl shadow-2xl w-full max-w-md">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-2xl font-black uppercase tracking-tighter flex items-center gap-2">
                <Settings className="text-purple-500" /> Settings
              </h2>
              <button onClick={() => setShowSettings(false)} className="text-zinc-500 hover:text-white p-2">
                <X size={24} />
              </button>
            </div>
            <div className="space-y-6">
              <div>
                <label className="text-zinc-500 text-xs uppercase tracking-widest block mb-3 font-bold">Game Mode</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['zen', 'classic', 'hardcore'] as GameMode[]).map(m => (
                    <button
                      key={m}
                      onClick={() => { startGame({ mode: m }); setShowSettings(false); }}
                      className={`py-3 rounded-xl border-2 font-bold capitalize transition-all ${settings.mode === m ? 'border-purple-500 bg-purple-500/10 text-purple-400' : 'border-zinc-800 text-zinc-500 hover:border-zinc-600'}`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                <div className="flex items-center justify-between p-4 bg-zinc-800/50 rounded-2xl border border-zinc-700">
                  <div className="flex items-center gap-3">
                    <EyeOff className={settings.hideMapLabels ? 'text-purple-500' : 'text-zinc-600'} />
                    <div>
                      <p className="font-bold text-sm">Hardcore Map</p>
                      <p className="text-[10px] text-zinc-500">Hide all regional & road labels</p>
                    </div>
                  </div>
                  <button 
                    onClick={() => startGame({ hideMapLabels: !settings.hideMapLabels })}
                    className={`w-12 h-7 rounded-full transition-colors relative ${settings.hideMapLabels ? 'bg-purple-600' : 'bg-zinc-600'}`}
                  >
                    <div className={`absolute top-1 w-5 h-5 bg-white rounded-full transition-all ${settings.hideMapLabels ? 'left-6' : 'left-1'}`} />
                  </button>
                </div>

                <div className="flex items-center justify-between p-4 bg-zinc-800/50 rounded-2xl border border-zinc-700">
                  <div className="flex items-center gap-3">
                    <ShieldAlert className={settings.avoidBigCities ? 'text-yellow-500' : 'text-zinc-600'} />
                    <div>
                      <p className="font-bold text-sm">Small Town Hero</p>
                      <p className="text-[10px] text-zinc-500">Avoid cities &gt; 1M population</p>
                    </div>
                  </div>
                  <button 
                    onClick={() => startGame({ avoidBigCities: !settings.avoidBigCities })}
                    className={`w-12 h-7 rounded-full transition-colors relative ${settings.avoidBigCities ? 'bg-purple-600' : 'bg-zinc-600'}`}
                  >
                    <div className={`absolute top-1 w-5 h-5 bg-white rounded-full transition-all ${settings.avoidBigCities ? 'left-6' : 'left-1'}`} />
                  </button>
                </div>

                <div className="flex flex-col gap-4 p-4 bg-zinc-800/50 rounded-2xl border border-zinc-700">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <Ruler className={settings.limitJumpDistance ? 'text-blue-500' : 'text-zinc-600'} />
                      <div>
                        <p className="font-bold text-sm">Max Jump Distance</p>
                        <p className="text-[10px] text-zinc-500">Limit move to {settings.maxJumpKm}km</p>
                      </div>
                    </div>
                    <button 
                      onClick={() => startGame({ limitJumpDistance: !settings.limitJumpDistance })}
                      className={`w-12 h-7 rounded-full transition-colors relative ${settings.limitJumpDistance ? 'bg-blue-600' : 'bg-zinc-600'}`}
                    >
                      <div className={`absolute top-1 w-5 h-5 bg-white rounded-full transition-all ${settings.limitJumpDistance ? 'left-6' : 'left-1'}`} />
                    </button>
                  </div>
                  
                  {settings.limitJumpDistance && (
                    <div className="px-2">
                      <input 
                        type="range" min="50" max="300" step="10" 
                        value={settings.maxJumpKm}
                        onChange={(e) => startGame({ maxJumpKm: parseInt(e.target.value) })}
                        className="w-full accent-blue-500 h-2 bg-zinc-700 rounded-lg appearance-none cursor-pointer"
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
            <button onClick={() => { startGame(); setShowSettings(false); }} className="w-full mt-8 bg-zinc-100 text-black py-4 rounded-2xl font-black text-lg shadow-xl active:scale-95 transition-transform">
              Apply & Restart
            </button>
          </div>
        </div>
      )}

      <header className="p-3 md:p-4 bg-zinc-900 border-b border-zinc-800 flex justify-between items-center z-[2000] shrink-0">
        <h1 className="text-lg md:text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-purple-400 to-pink-600">
          EuroRoute
        </h1>
        <div className="flex gap-1.5 md:gap-2">
          <div className="flex items-center gap-1.5 bg-zinc-800 px-2 md:px-3 py-1.5 rounded-lg border border-zinc-700">
            <Ruler className="text-blue-500" size={14} />
            <span className="font-mono font-bold text-xs md:text-sm">{totalDistanceKm}k</span>
          </div>
          <div className="flex items-center gap-1.5 bg-zinc-800 px-2 md:px-3 py-1.5 rounded-lg border border-zinc-700 text-xs">
            <Zap className={fuel < 5 ? 'text-red-500 animate-pulse' : 'text-yellow-500'} size={14} />
            <span className="font-mono font-bold">{settings.mode === 'zen' ? '∞' : fuel}</span>
          </div>
          {status === 'playing' && (
            <button 
              onClick={handleHint}
              className="flex items-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 px-2 md:px-3 py-1.5 rounded-lg transition-colors text-purple-400 border border-purple-500/30"
            >
              <Lightbulb size={18} />
              <span className="hidden sm:inline">Hint</span>
            </button>
          )}
          <button onClick={() => setShowSettings(true)} className="flex items-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 p-1.5 md:px-3 md:py-1.5 rounded-lg transition-colors border border-zinc-700">
            <Settings size={18} />
          </button>
          <button onClick={() => startGame()} className="flex items-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 p-1.5 md:px-3 md:py-1.5 rounded-lg transition-colors border border-zinc-700">
            <RefreshCw size={18} />
          </button>
        </div>
      </header>

      <main className="flex-1 relative">
        <GameMap 
          currentCity={currentCity} targetCity={targetCity} discoveredCities={discoveredCities} allCities={allCities}
          pathGeometries={pathGeometries} optimalPath={optimalPathIds} showOptimal={showOptimal} status={status}
          hideLabels={settings.hideMapLabels}
        />

        {/* Compact HUD for mobile */}
        <div className={`absolute top-2 left-2 right-2 flex flex-col gap-2 transition-all duration-300 ${showHud ? 'translate-y-0' : '-translate-y-[120%]'}`}>
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-2">
            <div className="bg-zinc-900/90 backdrop-blur-md p-2 md:p-3 rounded-xl border border-zinc-800 shadow-xl flex-1 min-w-[120px] text-center">
              <p className="text-zinc-500 text-[9px] uppercase tracking-widest mb-0.5">Current</p>
              <div className="flex items-center justify-center gap-1.5">
                <MapPin className="text-yellow-500" size={14} />
                <span className="text-xs md:text-sm font-bold truncate">{currentCity?.name || '...'}</span>
              </div>
            </div>
            <div className="bg-zinc-900/90 backdrop-blur-md p-2 md:p-3 rounded-xl border border-zinc-800 shadow-xl flex-1 min-w-[120px] text-center border-red-900/30">
              <p className="text-zinc-500 text-[9px] uppercase tracking-widest mb-0.5">Target</p>
              <div className="flex flex-col items-center justify-center">
                <div className="flex items-center gap-1.5">
                  <Flag className="text-red-500" size={14} />
                  <span className="text-xs md:text-sm font-bold truncate">{targetCity?.name || '...'}</span>
                </div>
              </div>
            </div>
            <div className="bg-zinc-900/90 backdrop-blur-md p-2 md:p-3 rounded-xl border border-zinc-800 shadow-xl flex-1 min-w-[140px] flex items-center justify-between px-3">
              <div className="text-center flex-1">
                <p className="text-zinc-500 text-[9px] uppercase tracking-widest mb-0.5">Distance</p>
                <p className="text-xs md:text-sm font-black">{Math.round(distanceToTarget)}km</p>
              </div>
              <div className="w-px h-5 bg-zinc-800 mx-2" />
              <div className="flex flex-col items-center flex-1">
                <p className="text-zinc-500 text-[9px] uppercase tracking-widest mb-0.5">Dir</p>
                <div className="transition-transform duration-500" style={{ transform: `rotate(${bearing}deg)` }}>
                  <Compass className="text-purple-500" size={16} />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* HUD Toggle */}
        <button 
          onClick={() => setShowHud(!showHud)}
          className={`absolute left-1/2 -translate-x-1/2 z-[1000] bg-zinc-900/80 border border-zinc-800 px-3 py-1 rounded-full text-zinc-500 transition-all shadow-lg ${showHud ? 'top-[4.5rem] md:top-20' : 'top-2'}`}
        >
          {showHud ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>

        <div className="absolute bottom-4 md:bottom-8 left-0 right-0 px-2 md:px-4 z-[2000]">
          {status === 'playing' ? (
            <CitySearch cities={allCities} onSelect={handleGuess} />
          ) : (
            <div className={`max-w-md mx-auto bg-zinc-900 border-2 ${status === 'won' ? 'border-green-500' : 'border-red-500'} p-4 rounded-3xl shadow-2xl backdrop-blur-lg transition-all duration-300 ${isMinimized ? 'opacity-40 translate-y-4 scale-95' : 'p-6'}`}>
              <div className="flex justify-between items-start mb-2 text-left">
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 ${status === 'won' ? 'bg-green-500/20' : 'bg-red-500/20'} rounded-full flex items-center justify-center`}>
                    {status === 'won' ? <CheckCircle className="text-green-500" size={24} /> : <AlertTriangle className="text-red-500" size={24} />}
                  </div>
                  <div>
                    <h2 className={`text-xl font-black ${status === 'won' ? 'text-green-400' : 'text-red-400'} uppercase tracking-tighter`}>
                      {status === 'won' ? 'Goal Reached!' : 'Out of Fuel!'}
                    </h2>
                    <p className="text-xs text-zinc-500 text-left">Traveled: <span className="text-white font-bold">{totalDistanceKm} km</span></p>
                  </div>
                </div>
                <button onClick={() => setIsMinimized(!isMinimized)} className="p-2 hover:bg-white/10 rounded-lg text-zinc-500">
                  {isMinimized ? <ChevronUp size={24} /> : <ChevronDown size={24} />}
                </button>
              </div>

              {!isMinimized && (
                <>
                  <div className="mb-4 text-sm bg-black/20 p-4 rounded-2xl border border-white/5 max-h-[25vh] overflow-y-auto no-scrollbar">
                    <p className="text-zinc-500 uppercase tracking-widest text-[10px] mb-3 font-bold">Optimal Route ({optimalCities.length - 1} steps · {getOptimalDistanceKm()} km)</p>
                    <div className="flex flex-wrap justify-center gap-2 leading-loose">
                      {optimalCities.map((name, i) => (
                        <span key={i} className="flex items-center">
                          <span className="text-white font-bold bg-white/5 px-2 py-0.5 rounded-lg border border-white/10">{name}</span>
                          {i < optimalCities.length - 1 && <span className="mx-1 text-zinc-600">→</span>}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-col gap-3">
                    <div className="flex gap-3">
                      <button onClick={() => startGame()} className="flex-1 bg-zinc-800 hover:bg-zinc-700 py-4 rounded-2xl font-bold transition-all active:scale-95">New Route</button>
                      <button 
                        onClick={() => { setShowOptimal(!showOptimal); if(!showOptimal) setIsMinimized(true); }}
                        className={`flex-1 ${showOptimal ? 'bg-green-600' : 'bg-zinc-800'} py-4 rounded-2xl font-bold transition-all flex items-center justify-center gap-2`}
                      >
                        <Eye size={20} /> Map
                      </button>
                    </div>
                    <button onClick={shareResult} className="w-full bg-purple-600 hover:bg-purple-500 py-4 rounded-2xl font-black text-lg flex items-center justify-center gap-2 shadow-lg shadow-purple-900/20 active:scale-95 transition-transform">
                      <Share2 size={20} /> Share Result
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default App;
