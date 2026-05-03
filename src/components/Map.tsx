import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { City } from '../hooks/useGameLogic';

interface MapProps {
  currentCity: City | null;
  targetCity: City | null;
  discoveredCities: Set<string>;
  allCities: City[];
  pathGeometries: [number, number][][];
  optimalPath: string[];
  showOptimal: boolean;
  status: string;
  hideLabels: boolean;
}

export const GameMap = ({ currentCity, targetCity, discoveredCities, allCities, pathGeometries, optimalPath, showOptimal, status, hideLabels }: MapProps) => {
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const isGameOver = status === 'won' || status === 'lost';

  useEffect(() => {
    if (map.current || !mapContainer.current) return;

    map.current = new maplibregl.Map({
      container: mapContainer.current,
      style: 'https://tiles.openfreemap.org/styles/dark',
      center: [10, 50],
      zoom: 4,
      attributionControl: false
    });

    map.current.on('load', () => {
      if (!map.current) return;

      if (hideLabels) {
        const layers = map.current.getStyle().layers;
        if (layers) {
          layers.forEach((l: any) => {
            if (l.type === 'symbol' && map.current) {
              map.current.setLayoutProperty(l.id, 'visibility', 'none');
            }
          });
        }
      }

      map.current.addSource('player-path', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.current.addLayer({
        id: 'player-path-layer',
        type: 'line',
        source: 'player-path',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#aa3bff', 'line-width': 5, 'line-opacity': 0.8 }
      });

      map.current.addSource('cities', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      map.current.addLayer({
        id: 'city-circles',
        type: 'circle',
        source: 'cities',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 4, 6, 8],
          'circle-color': ['case', ['get', 'isCurrent'], '#eab308', ['get', 'isTarget'], '#ef4444', '#3b82f6'],
          'circle-stroke-width': 2,
          'circle-stroke-color': '#ffffff',
          'circle-opacity': ['case', ['get', 'isDiscovered'], 1, 0.05]
        }
      });

      map.current.addLayer({
        id: 'game-city-labels',
        type: 'symbol',
        source: 'cities',
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Open Sans Regular'],
          'text-size': 11,
          'text-offset': [0, 1.5],
          'text-anchor': 'top'
        },
        paint: {
          'text-color': '#ffffff',
          'text-halo-color': '#000000',
          'text-halo-width': 1,
          'text-opacity': ['case', ['get', 'isDiscovered'], 1, 0]
        }
      });
    });

    return () => { map.current?.remove(); map.current = null; };
  }, [hideLabels]);

  useEffect(() => {
    if (!map.current || !map.current.isStyleLoaded()) return;

    const pathFeatures = pathGeometries.map(pts => ({
      type: 'Feature',
      geometry: { type: 'LineString', coordinates: pts.map(p => [p[1], p[0]]) }
    }));
    (map.current.getSource('player-path') as maplibregl.GeoJSONSource).setData({ type: 'FeatureCollection', features: pathFeatures as any });

    const cityFeatures = allCities.map(city => {
      const isDiscovered = discoveredCities.has(city.id);
      const isCurrent = currentCity?.id === city.id;
      const isTarget = targetCity?.id === city.id;
      const isOptimal = showOptimal && optimalPath.includes(city.id);
      if (!isDiscovered && !isTarget && !isGameOver && !isOptimal) return null;
      return {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [city.coords[1], city.coords[0]] },
        properties: {
          name: isDiscovered || isGameOver || isOptimal ? city.name : '???',
          isDiscovered: isDiscovered || isGameOver || isOptimal,
          isCurrent,
          isTarget
        }
      };
    }).filter(Boolean);
    (map.current.getSource('cities') as maplibregl.GeoJSONSource).setData({ type: 'FeatureCollection', features: cityFeatures as any });

    if (currentCity && !isGameOver && !showOptimal) {
      map.current.flyTo({ center: [currentCity.coords[1], currentCity.coords[0]], zoom: 7, duration: 1500 });
    }

    if (isGameOver || showOptimal) {
       const bounds = new maplibregl.LngLatBounds();
       allCities.filter(c => discoveredCities.has(c.id) || c.id === targetCity?.id || (showOptimal && optimalPath.includes(c.id))).forEach(c => {
         bounds.extend([c.coords[1], c.coords[0]]);
       });
       if (!bounds.isEmpty()) { map.current.fitBounds(bounds, { padding: 100, duration: 2000 }); }
    }
  }, [currentCity, targetCity, discoveredCities, pathGeometries, isGameOver, allCities, optimalPath, showOptimal]);

  return <div ref={mapContainer} className="w-full h-full" />;
};
