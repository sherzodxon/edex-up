import { createElement, useMemo, useState } from 'react';
import { Platform, Text, View, type TextStyle } from 'react-native';
import { WebView } from 'react-native-webview';
import { hasArabic, textDir } from '@edex/shared';
import { emptyContent, parseContent, renderLatex } from '@edex/shared/exam';
import { arabicStyle, mixed } from './arabic';
import { c } from './theme';

/**
 * Formula: KaTeX → MathML, kichik WebView'da (Android Chrome va iOS Safari MathML'ni o'zi chizadi, CSS/shrift kerak emas).
 * shortcut: har formula alohida WebView — savolda formula ko'p bo'lsa sekinlashishi mumkin; kerak bo'lsa SVG'ga o'tish.
 */
function MathView({ latex, size }: { latex: string; size: number }) {
  // web (faqat dev tekshiruvi): brauzer MathML'ni to'g'ridan-to'g'ri chizadi
  if (Platform.OS === 'web')
    return createElement('span', { style: { fontSize: size, color: c.ink, margin: '0 2px' }, dangerouslySetInnerHTML: { __html: renderLatex(latex, { big: true, output: 'mathml' }) } });
  return <NativeMath latex={latex} size={size} />;
}

function NativeMath({ latex, size }: { latex: string; size: number }) {
  const [box, setBox] = useState({ w: 40, h: size * 1.6 });
  const html = useMemo(() => {
    const mathml = renderLatex(latex, { big: true, output: 'mathml' });
    return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;padding:0;background:transparent;color:${c.ink};font-size:${size}px}#m{display:inline-block;padding:1px}</style></head><body><span id="m">${mathml}</span><script>function p(){var r=document.getElementById('m').getBoundingClientRect();window.ReactNativeWebView.postMessage(JSON.stringify({w:Math.ceil(r.width)+2,h:Math.ceil(r.height)+2}))}p();setTimeout(p,60);setTimeout(p,300)</script></body></html>`;
  }, [latex, size]);
  return (
    <View pointerEvents="none" style={{ width: box.w, height: box.h }}>
      <WebView
        originWhitelist={['about:blank']}
        source={{ html }}
        scrollEnabled={false}
        style={{ backgroundColor: 'transparent' }}
        onMessage={(e) => {
          try {
            const b = JSON.parse(e.nativeEvent.data) as { w: number; h: number };
            if (b.w > 2 && b.h > 2) setBox(b);
          } catch {
            /* e'tiborsiz */
          }
        }}
      />
    </View>
  );
}

/** Savol/variant matni: qalin, qiya, tagiga chizilgan va formula. */
export function RichText({ content, size = 16, style }: { content: unknown; size?: number; style?: TextStyle }) {
  const doc = parseContent(content) ?? emptyContent();
  return (
    <View style={{ gap: 4, flexShrink: 1 }}>
      {doc.blocks.map((block, i) => {
        const line = block.map((seg) => (seg.type === 'math' ? '' : seg.text)).join('');
        const rtl = textDir(line) === 'rtl';
        const mark = rtl ? '\u200f' : hasArabic(line) ? '\u200e' : '';
        return (
          <View key={i} style={{ flexDirection: rtl ? 'row-reverse' : 'row', flexWrap: 'wrap', alignItems: 'center' }}>
            {block.map((seg, j) =>
              seg.type === 'math' ? (
                <MathView key={j} latex={seg.latex} size={size} />
              ) : (
                <Text
                  key={j}
                  style={[
                    // test matni — Delius (web bilan bir xil)
                    { fontSize: size, color: c.ink, lineHeight: size * 1.45, fontFamily: 'Delius_400Regular' },
                    seg.bold && { fontFamily: 'Onest_700Bold' },
                    seg.italic && { fontStyle: 'italic' },
                    arabicStyle(seg.text, size, seg.bold),
                    seg.underline && { textDecorationLine: 'underline' },
                    style,
                  ]}
                >
                  {mark}
                  {mixed(seg.text, size, seg.bold)}
                </Text>
              ),
            )}
          </View>
        );
      })}
    </View>
  );
}
