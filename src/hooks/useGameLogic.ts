import { useState, useCallback, useMemo } from 'react';
import graphData from '../data/europe-graph.json';
import highwayData from '../data/highways.json';

export interface City {
  id: string;
  name: string;
  country: string;
  coords: [number, number];
  pop?: number;
}

export interface Highway {
  id: string;
  name: string;
  points: [number, number][];
  cities: string[];
}

export type GameMode = 'classic' | 'zen' | 'hardcore';

export interface GameSettings {
  mode: GameMode;
  avoidBigCities: boolean;
  maxPopulation: number;
  limitJumpDistance: boolean;
  maxJumpKm: number;
  hideMapLabels: boolean;
}

export interface GameState {
  startCity: City | null;
  targetCity: City | null;
  currentCity: City | null;
  path: string[];
  pathGeometries: [number, number][][];
  totalDistanceKm: number;
  discoveredCities: string[];
  allCities: City[]; 
  status: 'idle' | 'playing' | 'won' | 'lost';
  fuel: number;
  settings: GameSettings;
}

const STATIC_CITIES_MAP = new Map<string, City>();
graphData.cities.forEach((c) => STATIC_CITIES_MAP.set(c.id, c as City));

const ALL_CITIES_STATIC = Array.from(STATIC_CITIES_MAP.values());
const ALL_HIGHWAYS = highwayData.highways as Highway[];

const getHaversineDistance = (p1: [number, number], p2: [number, number]) => {
  const [lat1, lon1] = p1;
  const [lat2, lon2] = p2;
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat/2) * Math.sin(dLat/2) + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return Math.round(R * c);
};

const getShortestPathInternal = (start: string, end: string, adj: Map<string, string[]>) => {
  if (!start || !end) return [];
  const queue: [string, string[]][] = [[start, [start]]];
  const visited = new Set([start]);
  while (queue.length > 0) {
    const [curr, path] = queue.shift()!;
    if (curr === end) return path;
    (adj.get(curr) || []).forEach((neighbor) => {
      if (!visited.has(neighbor)) {
        visited.add(neighbor);
        queue.push([neighbor, [...path, neighbor]]);
      }
    });
  }
  return [];
};

const getRoadGeometry = async (start: [number, number], end: [number, number]): Promise<{ points: [number, number][], distance: number } | null> => {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${start[1]},${start[0]};${end[1]},${end[0]}?overview=full&geometries=geojson&snapping=any`;
    const response = await fetch(url);
    const data = await response.json();
    if (data.code === 'Ok' && data.routes && data.routes[0]) {
       if (data.routes[0].distance > 1000000) return null; 
       return {
         points: data.routes[0].geometry.coordinates.map((p: number[]) => [p[1], p[0]]),
         distance: Math.round(data.routes[0].distance / 1000) // Convert to km
       };
    }
  } catch (e) {
    console.error("Routing error:", e);
  }
  return null;
};

export const useGameLogic = () => {
  const [state, setState] = useState<GameState>({
    startCity: null,
    targetCity: null,
    currentCity: null,
    path: [],
    pathGeometries: [],
    totalDistanceKm: 0,
    discoveredCities: [],
    allCities: ALL_CITIES_STATIC,
    status: 'idle',
    fuel: 100,
    settings: {
      mode: 'classic',
      avoidBigCities: false,
      maxPopulation: 1000000,
      limitJumpDistance: true,
      maxJumpKm: 150,
      hideMapLabels: true,
    }
  });

  const activeAdjList = useMemo(() => {
    const list = new Map<string, string[]>();
    const { avoidBigCities, maxPopulation, limitJumpDistance, maxJumpKm } = state.settings;
    
    graphData.connections.forEach(([a, b]) => {
      const cityA = STATIC_CITIES_MAP.get(a);
      const cityB = STATIC_CITIES_MAP.get(b);
      if (!cityA || !cityB) return;
      if (avoidBigCities && ((cityA.pop || 0) > maxPopulation || (cityB.pop || 0) > maxPopulation)) return;
      if (limitJumpDistance && getHaversineDistance(cityA.coords, cityB.coords) > maxJumpKm) return;
      if (!list.has(a)) list.set(a, []);
      if (!list.has(b)) list.set(b, []);
      list.get(a)!.push(b);
      list.get(b)!.push(a);
    });
    return list;
  }, [state.settings.avoidBigCities, state.settings.maxPopulation, state.settings.limitJumpDistance, state.settings.maxJumpKm]);

  const startGame = useCallback((newSettings?: Partial<GameSettings>) => {
    setState(prev => {
      const settings = { ...prev.settings, ...newSettings };
      const tempAdj = new Map<string, string[]>();
      
      graphData.connections.forEach(([a, b]) => {
        const cityA = STATIC_CITIES_MAP.get(a); const cityB = STATIC_CITIES_MAP.get(b);
        if (!cityA || !cityB) return;
        if (settings.avoidBigCities && ((cityA.pop || 0) > settings.maxPopulation || (cityB.pop || 0) > settings.maxPopulation)) return;
        if (settings.limitJumpDistance && getHaversineDistance(cityA.coords, cityB.coords) > settings.maxJumpKm) return;
        if (!tempAdj.has(a)) tempAdj.set(a, []);
        if (!tempAdj.has(b)) tempAdj.set(b, []);
        tempAdj.get(a)!.push(b);
        tempAdj.get(b)!.push(a);
      });

      const cityIds = Array.from(tempAdj.keys());
      if (cityIds.length < 2) return { ...prev, settings, status: 'idle' };

      let startId = '';
      let targetId = '';
      let shortest: string[] = [];
      let attempts = 0;

      while ((startId === targetId || shortest.length < 4) && attempts < 50) {
        startId = cityIds[Math.floor(Math.random() * cityIds.length)];
        targetId = cityIds[Math.floor(Math.random() * cityIds.length)];
        shortest = getShortestPathInternal(startId, targetId, tempAdj);
        attempts++;
      }

      if (shortest.length === 0) return { ...prev, settings, status: 'idle' };

      return {
        ...prev,
        settings,
        startCity: STATIC_CITIES_MAP.get(startId)!,
        targetCity: STATIC_CITIES_MAP.get(targetId)!,
        currentCity: STATIC_CITIES_MAP.get(startId)!,
        path: [startId],
        pathGeometries: [],
        totalDistanceKm: 0,
        discoveredCities: [startId],
        allCities: ALL_CITIES_STATIC,
        status: 'playing',
        fuel: settings.mode === 'zen' ? Infinity : shortest.length + (settings.mode === 'hardcore' ? 2 : 6),
      };
    });
  }, []);

  const makeGuess = useCallback(async (cityId: string, cityObj?: City) => {
    if (state.status !== 'playing' || !state.currentCity) return false;

    const neighbors = activeAdjList.get(state.currentCity.id) || [];
    let roadInfo: { points: [number, number][], distance: number } | null = null;
    let nextCity: City | null = null;

    if (neighbors.includes(cityId)) {
      nextCity = STATIC_CITIES_MAP.get(cityId)!;
    } else if (cityObj) {
      if (state.settings.limitJumpDistance && getHaversineDistance(state.currentCity.coords, cityObj.coords) > state.settings.maxJumpKm) {
        return false;
      }
      nextCity = cityObj;
    }

    if (nextCity) {
      roadInfo = await getRoadGeometry(state.currentCity.coords, nextCity.coords);
    }

    if (nextCity && roadInfo) {
      setState(prev => {
        const isWin = nextCity!.id === prev.targetCity?.id;
        const nextFuel = prev.fuel - 1;
        const alreadyInList = prev.allCities.some(c => c.id === nextCity!.id);

        return {
          ...prev,
          currentCity: nextCity!,
          path: [...prev.path, nextCity!.id],
          pathGeometries: [...prev.pathGeometries, roadInfo!.points],
          totalDistanceKm: prev.totalDistanceKm + roadInfo!.distance,
          discoveredCities: Array.from(new Set([...prev.discoveredCities, nextCity!.id])),
          allCities: alreadyInList ? prev.allCities : [...prev.allCities, nextCity!],
          status: isWin ? 'won' : (nextFuel <= 0 && prev.settings.mode !== 'zen' ? 'lost' : 'playing'),
          fuel: nextFuel,
        };
      });
      return true;
    }
    return false;
  }, [activeAdjList, state.currentCity, state.status, state.settings.limitJumpDistance, state.settings.maxJumpKm]);

  // ... (getHint remains same)

  const getOptimalPath = useCallback(() => {
    if (!state.startCity || !state.targetCity) return [];
    return getShortestPathInternal(state.startCity.id, state.targetCity.id, activeAdjList);
  }, [state.startCity, state.targetCity, activeAdjList]);

  const getOptimalDistanceKm = useCallback(() => {
    const pathIds = getOptimalPath();
    let total = 0;
    for (let i = 0; i < pathIds.length - 1; i++) {
      const c1 = STATIC_CITIES_MAP.get(pathIds[i]);
      const c2 = STATIC_CITIES_MAP.get(pathIds[i+1]);
      if (c1 && c2) {
        total += getHaversineDistance(c1.coords, c2.coords);
      }
    }
    return Math.round(total);
  }, [getOptimalPath]);

  const getDistanceToTarget = useCallback(() => {
    if (!state.currentCity || !state.targetCity) return 0;
    return getHaversineDistance(state.currentCity.coords, state.targetCity.coords);
  }, [state.currentCity, state.targetCity]);

  const getBearingToTarget = useCallback(() => {
    if (!state.currentCity || !state.targetCity) return 0;
    const [lat1, lon1] = state.currentCity.coords;
    const [lat2, lon2] = state.targetCity.coords;
    const y = Math.sin((lon2 - lon1) * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180);
    const x = Math.cos(lat1 * Math.PI / 180) * Math.sin(lat2 * Math.PI / 180) - Math.sin(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.cos((lon2 - lon1) * Math.PI / 180);
    const brng = Math.atan2(y, x) * 180 / Math.PI;
    return (brng + 360) % 360;
  }, [state.currentCity, state.targetCity]);

  return {
    ...state,
    discoveredCities: new Set(state.discoveredCities),
    startGame,
    makeGuess,
    getHint: useCallback(() => {
      if (!state.currentCity || !state.targetCity || state.status !== 'playing') return null;
      const shortest = getShortestPathInternal(state.currentCity.id, state.targetCity.id, activeAdjList);
      if (shortest.length > 1) {
        if (state.settings.mode !== 'zen') {
          setState(prev => ({ ...prev, fuel: Math.max(0, prev.fuel - 2) }));
        }
        return STATIC_CITIES_MAP.get(shortest[1])!;
      }
      return null;
    }, [state.currentCity, state.targetCity, state.status, state.settings.mode, activeAdjList]),
    getOptimalPath,
    getOptimalDistanceKm,
    getDistanceToTarget,
    getBearingToTarget,
    highways: ALL_HIGHWAYS,
  };
};
