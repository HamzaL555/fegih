import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';

import { getSharedLocation, peekSharedLocation } from '@/services/location';
import { usePreferencesStore } from '@/store/preferencesStore';

function cityLocation(city: { latitude: number; longitude: number }): Location.LocationObject {
  return {
    coords: {
      latitude: city.latitude,
      longitude: city.longitude,
      altitude: null,
      accuracy: null,
      altitudeAccuracy: null,
      heading: null,
      speed: null,
    },
    timestamp: Date.now(),
  };
}

export function useUserLocation() {
  const prayerCity = usePreferencesStore((state) => state.prayerCity);
  const [location, setLocation] = useState<Location.LocationObject | undefined>(peekSharedLocation);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<unknown>();

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(undefined);
    try {
      if (prayerCity.name !== 'Bakı') {
        setLocation(cityLocation(prayerCity));
        return;
      }
      try {
        setLocation(await getSharedLocation());
      } catch {
        setLocation(cityLocation(prayerCity));
      }
    } finally {
      setIsLoading(false);
    }
  }, [prayerCity]);

  useEffect(() => {
    void load();
  }, [load]);

  return { location, isLoading, error, retry: load, cityName: prayerCity.name };
}
