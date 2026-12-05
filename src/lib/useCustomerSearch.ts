import { useEffect, useMemo, useState } from 'react';

import { useNearby } from './api/hooks';
import { NEARBY_RADIUS_M } from './geo';
import { categoriesFor } from './search';
import { useApp } from './store';
import type { CategoryId } from './types';

/** Shared state for the Explore list and the Map: location, radius, search and filters. */
export function useCustomerSearch() {
  const { location, hasLocation, locationStatus, refreshLocation } = useApp();
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [radius, setRadius] = useState(NEARBY_RADIUS_M);
  const [category, setCategory] = useState<CategoryId | 'all'>('all');
  const [openOnly, setOpenOnly] = useState(false);
  const [offersOnly, setOffersOnly] = useState(false);

  useEffect(() => {
    if (locationStatus === 'idle') refreshLocation();
  }, [locationStatus, refreshLocation]);

  useEffect(() => {
    const id = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(id);
  }, [query]);

  const located = hasLocation;
  const nearby = useNearby(
    located
      ? { lat: location.latitude, lng: location.longitude, radius, q: debounced || undefined, cats: debounced ? categoriesFor(debounced) : undefined }
      : null,
  );

  // Always nearest first — also while searching.
  const shops = useMemo(
    () =>
      (nearby.data ?? [])
        .filter((s) => (category === 'all' || s.category === category) && (!openOnly || s.is_open) && (!offersOnly || (s.offer_count ?? 0) > 0))
        .sort((a, b) => a.distance_m - b.distance_m),
    [nearby.data, category, openOnly, offersOnly],
  );
  const openCount = shops.filter((s) => s.is_open).length;

  return {
    location,
    locationStatus,
    located,
    refreshLocation,
    query,
    setQuery,
    searching: debounced,
    radius,
    setRadius,
    category,
    setCategory,
    openOnly,
    setOpenOnly,
    offersOnly,
    setOffersOnly,
    nearby,
    shops,
    openCount,
  };
}
