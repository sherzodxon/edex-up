import { Text, type TextStyle } from 'react-native';
import { arabicParts, bidi, hasArabic, textDir } from '@edex/shared';

const font = (size: number, bold: boolean): TextStyle => ({
  fontFamily: bold ? 'NotoNaskhArabic_700Bold' : 'NotoNaskhArabic_500Medium',
  fontSize: Math.round(size * 1.18),
});

/** Arabcha matn uslubi: Noto Naskh, kattaroq va harakatlar sig'adigan qator; o'ngdan chapga. Matnning o'zi `bidi()` bilan beriladi. */
export const arabicStyle = (text: string, size: number, bold = false): TextStyle | null =>
  hasArabic(text) && textDir(text) === 'rtl'
    ? {
        ...font(size, bold),
        lineHeight: Math.round(size * 2.1),
        fontStyle: 'normal',
        textAlign: 'right',
      }
    : null;

/** Aralash matn («كِتَابٌ» tarjimasi qaysi?): arabcha bo'laklari Noto Naskh'da. `Text` ichida ishlatiladi. */
export const mixed = (text: string, size: number, bold = false) =>
  hasArabic(text)
    ? arabicParts(bidi(text)).map((p, i) =>
        hasArabic(p) ? (
          <Text key={i} style={font(size, bold)}>
            {p}
          </Text>
        ) : (
          p
        ),
      )
    : text;
