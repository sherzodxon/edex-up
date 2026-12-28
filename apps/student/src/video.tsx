/**
 * Brend video pleyer (web'dagi `components/video-player.tsx` kabi): o'z boshqaruv tugmalari, ±10 s, tezlik, progress, to'liq ekran.
 * Yuklab olish va PiP yo'q (CLAUDE.md: video faqat guruh a'zolariga, yuklab olinmaydi).
 */
import { Ionicons } from '@expo/vector-icons';
import { useEvent, useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { uz } from '@edex/shared';
import { Dots } from './loaders';
import { c } from './theme';

const RATES = [1, 1.25, 1.5, 2, 0.75];
const fmt = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(h ? 2 : 1, '0');
  return `${h ? `${h}:` : ''}${mm}:${String(s % 60).padStart(2, '0')}`;
};

function Round({ icon, size = 26, onPress, label, big }: { icon: React.ComponentProps<typeof Ionicons>['name']; size?: number; onPress: () => void; label: string; big?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={10}
      accessibilityLabel={label}
      style={({ pressed }) => ({
        width: big ? 68 : 46,
        height: big ? 68 : 46,
        borderRadius: 999,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: big ? c.brand600 : '#ffffff26',
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <Ionicons name={icon} size={size} color="#fff" />
    </Pressable>
  );
}

export function LessonVideo({ uri, title, onFirstPlay }: { uri: string; title: string; onFirstPlay?: () => void }) {
  const player = useVideoPlayer({ uri }, (p) => {
    p.timeUpdateEventInterval = 0.5;
  });
  const view = useRef<VideoView>(null);
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [rate, setRate] = useState(1);
  const [shown, setShown] = useState(true);
  const [width, setWidth] = useState(1);
  useEventListener(player, 'timeUpdate', (e) => {
    setTime(e.currentTime);
    if (player.duration) setDuration(player.duration);
  });

  const played = useRef(false);
  useEffect(() => {
    if (!isPlaying || played.current) return;
    played.current = true;
    onFirstPlay?.();
  }, [isPlaying, onFirstPlay]);

  // o'ynayotganda boshqaruv 3 soniyadan keyin yashirinadi
  useEffect(() => {
    if (!shown || !isPlaying) return;
    const id = setTimeout(() => setShown(false), 3000);
    return () => clearTimeout(id);
  }, [shown, isPlaying, time]);

  const toggle = () => (isPlaying ? player.pause() : player.play());
  const seek = (ratio: number) => {
    if (!duration) return;
    player.currentTime = Math.min(duration, Math.max(0, ratio * duration));
    setTime(player.currentTime);
  };
  const nextRate = () => {
    const r = RATES[(RATES.indexOf(rate) + 1) % RATES.length];
    player.playbackRate = r;
    setRate(r);
  };
  const pct = duration ? Math.min(1, time / duration) : 0;

  return (
    <View style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: 18, overflow: 'hidden', backgroundColor: '#000' }}>
      <VideoView
        ref={view}
        player={player}
        nativeControls={false}
        contentFit="contain"
        fullscreenOptions={{ enable: true }}
        allowsPictureInPicture={false}
        style={{ position: 'absolute', inset: 0 }}
      />
      <Pressable style={{ position: 'absolute', inset: 0 }} onPress={() => setShown(!shown)} accessibilityLabel={title} />
      {status === 'loading' && <Dots color="#fff" style={{ position: 'absolute', alignSelf: 'center', top: '42%' }} />}
      {status === 'error' && (
        <Text style={{ position: 'absolute', alignSelf: 'center', top: '42%', color: '#fff', fontFamily: 'Onest_600SemiBold' }}>{uz.video.error}</Text>
      )}
      {(shown || !isPlaying) && status !== 'loading' && status !== 'error' && (
        <View pointerEvents="box-none" style={{ position: 'absolute', inset: 0, backgroundColor: '#16132b66', justifyContent: 'space-between' }}>
          <View pointerEvents="none" style={{ padding: 12 }}>
            <Text numberOfLines={1} style={{ color: '#fff', fontFamily: 'Onest_600SemiBold', fontSize: 13 }}>
              {title}
            </Text>
          </View>
          <View pointerEvents="box-none" style={{ flexDirection: 'row', alignSelf: 'center', alignItems: 'center', gap: 28 }}>
            <Round icon="play-back" label={uz.video.back10} onPress={() => player.seekBy(-10)} />
            <Round big icon={isPlaying ? 'pause' : 'play'} size={32} label={isPlaying ? uz.video.pause : uz.video.play} onPress={toggle} />
            <Round icon="play-forward" label={uz.video.forward10} onPress={() => player.seekBy(10)} />
          </View>
          <View style={{ paddingHorizontal: 12, paddingBottom: 10, gap: 6 }}>
            <Pressable
              onLayout={(e) => setWidth(e.nativeEvent.layout.width || 1)}
              onPress={(e) => seek(e.nativeEvent.locationX / width)}
              hitSlop={{ top: 12, bottom: 12 }}
              accessibilityRole="adjustable"
              accessibilityLabel={uz.video.seek}
              style={{ height: 14, justifyContent: 'center' }}
            >
              <View style={{ height: 4, borderRadius: 2, backgroundColor: '#ffffff40' }}>
                <View style={{ height: 4, borderRadius: 2, backgroundColor: c.brand500, width: `${pct * 100}%` }} />
              </View>
              <View style={{ position: 'absolute', left: Math.max(0, pct * width - 7), width: 14, height: 14, borderRadius: 7, backgroundColor: '#fff' }} />
            </Pressable>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ color: '#fff', fontFamily: 'JetBrainsMono_500Medium', fontSize: 12 }}>{`${fmt(time)} / ${fmt(duration)}`}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                <Pressable onPress={nextRate} hitSlop={8} accessibilityLabel={uz.video.speed}>
                  <Text style={{ color: '#fff', fontFamily: 'JetBrainsMono_500Medium', fontSize: 12, borderWidth: 1, borderColor: '#ffffff80', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 }}>
                    {`${rate}x`}
                  </Text>
                </Pressable>
                <Pressable onPress={() => void view.current?.enterFullscreen()} hitSlop={8} accessibilityLabel={uz.video.fullscreen}>
                  <Ionicons name="expand" size={20} color="#fff" />
                </Pressable>
              </View>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}
