import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { useTheme } from '@/providers/ThemeProvider';
import { PRAYER_CITIES, usePreferencesStore } from '@/store/preferencesStore';

export function PrayerCityPicker() {
  const { colors } = useTheme();
  const city = usePreferencesStore((state) => state.prayerCity);
  const setCity = usePreferencesStore((state) => state.setPrayerCity);
  const [visible, setVisible] = useState(false);

  return (
    <>
      <Card>
        <Pressable onPress={() => setVisible(true)} accessibilityRole="button">
          <AppText variant="caption" color={colors.textMuted}>Şəhər</AppText>
          <AppText variant="subtitle" color={colors.primary}>{city.name}  ▾</AppText>
        </Pressable>
      </Card>
      <Modal visible={visible} transparent animationType="fade" onRequestClose={() => setVisible(false)}>
        <View style={styles.overlay}>
          <Card>
            <AppText variant="subtitle">Şəhər seç</AppText>
            {PRAYER_CITIES.map((item) => (
              <Pressable key={item.name} onPress={() => { setCity(item); setVisible(false); }} style={styles.option}>
                <AppText color={city.name === item.name ? colors.primary : colors.text}>
                  {city.name}{city.name === item.name ? '  ✓' : ''}
                </AppText>
              </Pressable>
            ))}
            <Button label="Bağla" onPress={() => setVisible(false)} variant="secondary" />
          </Card>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: '#0008', justifyContent: 'center', padding: 24 },
  option: { paddingVertical: 12 },
});
