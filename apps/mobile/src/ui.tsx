import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';

/** Lightning brand, shared with the web dashboard: red field, cream type, Fredoka, lowercase. */
export const brand = {
  bg: '#C62E2E',
  fg: '#FDFCF8',
  dim: 'rgba(253,252,248,0.78)',
  line: 'rgba(253,252,248,0.28)',
  blue: '#1B46C2',
  ink: '#091843',
};

export const fonts = {
  regular: 'Fredoka_400Regular',
  medium: 'Fredoka_500Medium',
  semibold: 'Fredoka_600SemiBold',
};

/** Kept for the screens' existing API; every token now maps onto the brand. */
export function useTheme() {
  return {
    dark: true,
    bg: brand.bg,
    card: 'transparent',
    border: brand.line,
    text: brand.fg,
    muted: brand.dim,
    primary: brand.fg,
    success: brand.fg,
    warn: brand.fg,
    danger: brand.ink,
  };
}

function familyFor(weight: TextStyle['fontWeight']) {
  const w = Number(weight ?? 400);
  return w >= 600 ? fonts.semibold : w >= 500 ? fonts.medium : fonts.regular;
}

/** Maps fontWeight onto the matching Fredoka file (custom fonts ignore fontWeight on Android). */
function typeStyle(style: StyleProp<TextStyle>): TextStyle {
  const flat = StyleSheet.flatten(style) ?? {};
  const { fontWeight, ...rest } = flat;
  return { ...rest, fontFamily: familyFor(fontWeight) };
}

export function Bolt({ size = 28, color = brand.fg }: { size?: number; color?: string }) {
  return (
    <Svg width={size * 0.555} height={size} viewBox="0 0 55.5 100">
      <Path d="M49.6 0 27.9 0 0 42.9 22.2 42.6 4.8 66.2 27.8 64.8 8.8 100 53.4 49.6 36.2 49.5 55.5 27.2 31.2 28.6Z" fill={color} />
    </Svg>
  );
}

export function Card({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <View style={styles.card}>
      {title && (
        <View style={styles.legendWrap}>
          <Text style={[styles.legend, typeStyle({ fontWeight: '500' })]}>{title}</Text>
        </View>
      )}
      {children}
    </View>
  );
}

/** Chunky poster headline with the navy offset shadow from the brand's posts. */
export function H1({ children, size = 44 }: { children: ReactNode; size?: number }) {
  return <Text style={[styles.display, { fontSize: size, lineHeight: size * 1.02 }, typeStyle({ fontWeight: '600' })]}>{children}</Text>;
}

export function Label({ children }: { children: ReactNode }) {
  return <Text style={[styles.label, typeStyle({ fontWeight: '500' })]}>{children}</Text>;
}

export function P({ children, muted, style }: { children: ReactNode; muted?: boolean; style?: StyleProp<TextStyle> }) {
  return <Text style={typeStyle([styles.p, { color: muted ? brand.dim : brand.fg }, style])}>{children}</Text>;
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  busy,
  disabled,
}: {
  title: string;
  onPress: () => void;
  /** primary: solid cream pill (main action). secondary: outlined pill. */
  variant?: 'primary' | 'secondary';
  busy?: boolean;
  disabled?: boolean;
}) {
  const solid = variant === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || busy}
      style={({ pressed }) => [
        styles.button,
        solid ? { backgroundColor: brand.fg, borderColor: brand.fg } : { borderColor: brand.fg },
        pressed && { opacity: 0.75 },
        disabled && { opacity: 0.4 },
      ]}
    >
      {busy ? (
        <ActivityIndicator color={solid ? brand.bg : brand.fg} />
      ) : (
        <Text style={[styles.buttonText, typeStyle({ fontWeight: solid ? '600' : '500' }), { color: solid ? brand.bg : brand.fg }]}>
          {title.toLowerCase()}
        </Text>
      )}
    </Pressable>
  );
}

export function Input(props: TextInputProps) {
  return (
    <TextInput
      placeholderTextColor={brand.dim}
      selectionColor={brand.fg}
      cursorColor={brand.fg}
      {...props}
      style={[styles.input, { fontFamily: fonts.medium }, props.style]}
    />
  );
}

export const styles = StyleSheet.create({
  card: { borderWidth: 1, borderColor: brand.fg, borderRadius: 4, paddingHorizontal: 18, paddingTop: 22, paddingBottom: 18, gap: 10 },
  legendWrap: { position: 'absolute', top: -11, left: 14, backgroundColor: brand.bg, paddingHorizontal: 8 },
  legend: { color: brand.fg, fontSize: 12, letterSpacing: 3.6, textTransform: 'lowercase' },
  display: {
    color: brand.fg,
    letterSpacing: -0.5,
    textTransform: 'lowercase',
    textShadowColor: 'rgba(9,24,67,0.55)',
    textShadowOffset: { width: 2, height: 3 },
    textShadowRadius: 0,
  },
  label: { color: brand.dim, fontSize: 12, letterSpacing: 2.6, textTransform: 'lowercase' },
  p: { fontSize: 15, lineHeight: 22, letterSpacing: 0.4, textTransform: 'lowercase' },
  button: { borderWidth: 1, borderRadius: 999, paddingVertical: 14, paddingHorizontal: 26, alignItems: 'center' },
  buttonText: { fontSize: 15, letterSpacing: 3 },
  input: {
    borderBottomWidth: 1,
    borderBottomColor: brand.line,
    paddingVertical: 12,
    fontSize: 20,
    letterSpacing: 1,
    textAlign: 'center',
    color: brand.fg,
  },
});
