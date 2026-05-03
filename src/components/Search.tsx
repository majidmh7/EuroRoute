import { useState, useMemo, useEffect } from 'react';
import type { KeyboardEvent } from 'react';
import type { City } from '../hooks/useGameLogic';
import { Search as SearchIcon, Loader2, Globe } from 'lucide-react';

interface SearchProps {
  cities: City[];
  onSelect: (city: City) => void;
  disabled?: boolean;
}

export const CitySearch = ({ cities, onSelect, disabled }: SearchProps) => {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isSearching, setIsSearching] = useState(false);
  const [osmResults, setOsmResults] = useState<City[]>([]);

  const localResults = useMemo(() => {
    if (query.length < 2) return [];
    return cities
      .filter(c => c.name.toLowerCase().includes(query.toLowerCase()))
      .slice(0, 3);
  }, [cities, query]);

  useEffect(() => {
    if (query.length < 3) {
      setOsmResults([]);
      return;
    }

    const timeout = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=10&bbox=-25,35,45,71`);
        const data = await res.json();
        
        if (!data || !data.features) {
          setOsmResults([]);
          return;
        }

        const results: City[] = data.features
          .filter((f: any) => 
            ['city', 'town', 'village', 'hamlet'].includes(f.properties.type) || 
            ['city', 'town', 'village', 'hamlet'].includes(f.properties.osm_value)
          )
          .map((f: any) => ({
            id: `osm-${f.properties.osm_id}-${Math.random().toString(36).substring(2, 7)}`,
            name: f.properties.name,
            country: f.properties.country || f.properties.state || 'EU',
            coords: [f.geometry.coordinates[1], f.geometry.coordinates[0]],
            pop: f.properties.population || 0
          }));
        
        const filteredOsm = results.filter(r => !localResults.some(l => l.name.toLowerCase() === r.name.toLowerCase()));
        setOsmResults(filteredOsm);
      } catch (e) {
        console.error("OSM Search Error", e);
      } finally {
        setIsSearching(false);
      }
    }, 400);

    return () => clearTimeout(timeout);
  }, [query, localResults]);

  const allResults = [...localResults, ...osmResults];

  useMemo(() => {
    setSelectedIndex(0);
  }, [allResults.length]);

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (allResults.length === 0) return;

    if (e.key === 'Tab') {
      e.preventDefault();
      setQuery(allResults[selectedIndex].name);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const selected = allResults[selectedIndex];
      onSelect(selected);
      setQuery('');
      setIsOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % allResults.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + allResults.length) % allResults.length);
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  return (
    <div className="relative w-full max-w-lg mx-auto px-2">
      <div className="relative">
        {isOpen && allResults.length > 0 && (
          <ul className="absolute z-[3000] w-full bottom-full mb-3 bg-zinc-900/95 backdrop-blur-xl border-2 border-zinc-700 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-300">
            <div className="px-4 py-2.5 bg-zinc-800/80 border-b border-zinc-700 text-[10px] uppercase tracking-[0.2em] text-zinc-400 font-black flex justify-between">
              <span>{isSearching ? 'Searching Europe...' : 'Destinations'}</span>
              <span className="hidden sm:inline text-purple-500">Tab to fill · Enter to Go</span>
            </div>
            {allResults.map((city, index) => {
              const isOsm = city.id.startsWith('osm-');
              return (
                <li
                  key={city.id}
                  className={`px-5 py-4 cursor-pointer text-white flex justify-between items-center transition-all border-b border-zinc-800 last:border-0 ${index === selectedIndex ? 'bg-purple-600/40 text-purple-200' : 'active:bg-zinc-800'}`}
                  onClick={() => {
                    onSelect(city);
                    setQuery('');
                    setIsOpen(false);
                  }}
                  onMouseEnter={() => setSelectedIndex(index)}
                >
                  <div className="flex flex-col">
                    <div className="flex items-center gap-2.5">
                      <span className="font-bold text-base md:text-lg">{city.name}</span>
                      {isOsm && <Globe size={14} className="text-zinc-500" />}
                    </div>
                    <span className="text-xs text-zinc-500 font-medium uppercase tracking-wider">{city.country}</span>
                  </div>
                  <div className={`text-[10px] font-black px-2 py-1 rounded border transition-colors ${index === selectedIndex ? 'bg-purple-500 border-purple-400 text-white' : 'border-zinc-700 text-zinc-500'}`}>
                    {index === selectedIndex ? 'GO' : 'SELECT'}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <div className="relative">
          <input
            type="text"
            className="w-full bg-zinc-950/90 backdrop-blur-2xl border-2 border-zinc-800 text-white rounded-3xl py-4 md:py-5 px-14 focus:outline-none focus:ring-4 focus:ring-purple-500/30 focus:border-purple-500 transition-all shadow-2xl disabled:opacity-50 text-lg md:text-xl placeholder:text-zinc-700 font-medium"
            placeholder="Search town..."
            value={query}
            autoComplete="off"
            autoCorrect="off"
            spellCheck="false"
            onChange={(e) => {
              setQuery(e.target.value);
              setIsOpen(true);
            }}
            onKeyDown={handleKeyDown}
            onFocus={() => setIsOpen(true)}
            disabled={disabled}
          />
          <div className="absolute left-5 top-1/2 -translate-y-1/2 transition-colors">
            {isSearching ? <Loader2 className="text-purple-500 animate-spin" size={24} /> : <SearchIcon className="text-zinc-500" size={24} />}
          </div>
        </div>
      </div>
    </div>
  );
};
