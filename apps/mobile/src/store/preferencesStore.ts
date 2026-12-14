import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { AppLocale, ThemeMode } from '@/types/domain';

export interface NotificationPreferences {
  enabled: boolean;
  quiz: boolean;
  prayerTimes: boolean;
  rewards: boolean;
  missions: boolean;
}

export const PRAYER_CITIES = [
  { name: 'Bakı', latitude: 40.41, longitude: 49.87 },
  { name: 'Gəncə', latitude: 40.68, longitude: 46.36 },
  { name: 'Sumqayıt', latitude: 40.59, longitude: 49.63 },
  { name: 'Şəki', latitude: 41.19, longitude: 47.17 },
  { name: 'Lənkəran', latitude: 38.75, longitude: 48.85 },
  { name: 'Naxçıvan', latitude: 39.21, longitude: 45.41 },
] as const;

export type PrayerCity = (typeof PRAYER_CITIES)[number];

interface PreferencesState {
  prayerCity: PrayerCity;
  setPrayerCity: (city: PrayerCity) => void;
  themeMode: ThemeMode;
  locale: AppLocale | 'system';
  notifications: NotificationPreferences;
  setThemeMode: (themeMode: ThemeMode) => void;
  setLocale: (locale: AppLocale | 'system') => void;
  setNotificationPreference: (key: keyof NotificationPreferences, value: boolean) => void;
  setNotifications: (value: Partial<NotificationPreferences>) => void;
  hasHydrated: boolean;
  setHasHydrated: (value: boolean) => void;
}

const defaultNotifications: NotificationPreferences = {
  enabled: true,
  quiz: true,
  prayerTimes: true,
  rewards: true,
  missions: true,
};

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      prayerCity: PRAYER_CITIES[0],
      setPrayerCity: (prayerCity) => set({ prayerCity }),
      themeMode: 'system',
      locale: 'system',
      notifications: defaultNotifications,
      hasHydrated: false,
      setThemeMode: (themeMode) => set({ themeMode }),
      setLocale: (locale) => set({ locale }),
      setNotificationPreference: (key, value) =>
        set((state) => ({ notifications: { ...state.notifications, [key]: value } })),
      setNotifications: (value) =>
        set((state) => ({ notifications: { ...state.notifications, ...value } })),
      setHasHydrated: (hasHydrated) => set({ hasHydrated }),
    }),
    {
      name: 'fegih-safe-preferences',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        prayerCity: state.prayerCity,
        themeMode: state.themeMode,
        locale: state.locale,
        notifications: state.notifications,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    },
  ),
);
