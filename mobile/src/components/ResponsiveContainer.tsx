import React from 'react';
import { View, StyleSheet, Platform, useWindowDimensions } from 'react-native';

export function useResponsiveLayout() {
  const { width, height } = useWindowDimensions();
  const isWeb = Platform.OS === 'web';
  const isDesktop = isWeb && width >= 900;
  const isTablet = isWeb && width >= 600 && width < 900;
  return {
    width,
    height,
    isWeb,
    isDesktop,
    isTablet,
    numColumns: isDesktop ? 2 : 1,
  };
}

interface Props {
  children: React.ReactNode;
  maxWidth?: number;
}

export default function ResponsiveContainer({ children, maxWidth = 1080 }: Props) {
  const { isDesktop } = useResponsiveLayout();

  return (
    <View style={styles.outer}>
      <View
        style={[
          styles.inner,
          isDesktop && {
            maxWidth,
            width: '100%',
            alignSelf: 'center',
            paddingHorizontal: 24,
          },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    flex: 1,
    width: '100%',
  },
  inner: {
    flex: 1,
    width: '100%',
  },
});
