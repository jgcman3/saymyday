import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import { usePathname } from 'expo-router';
import { useApp } from '../lib/state';

const volume = 0.22;
const fadeMs = 240;

export function WelcomeMusic({ launching }: { launching: boolean }) {
  const path = usePathname();
  const { profile } = useApp();
  const welcome = launching || (path === '/' && !profile) || path === '/learning-guide' || path === '/signup-complete';
  const [playing, setPlaying] = useState(false);

  // Release immediately before any recording screen, even during a fade.
  if (Platform.OS === 'web' || path === '/first-sentences' || path === '/create' || path === '/practice'
    || path.startsWith('/card/') || (!welcome && !playing)) return null;
  return <WelcomePlayer fading={!welcome} onPlaying={setPlaying} />;
}

function WelcomePlayer({ fading, onPlaying }: { fading: boolean; onPlaying(playing: boolean): void }) {
  const player = useAudioPlayer(require('../../assets/first-light.m4a'));
  useEffect(() => {
    if (fading) {
      const start = Date.now();
      const timer = setInterval(() => {
        const remaining = Math.max(0, 1 - (Date.now() - start) / fadeMs);
        player.volume = volume * remaining;
        if (!remaining) {
          clearInterval(timer);
          onPlaying(false);
        }
      }, 20);
      return () => clearInterval(timer);
    }
    let active = true;
    function update() {
      if (AppState.currentState !== 'active') {
        player.pause();
        return;
      }
      void setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers',
        allowsRecording: false, shouldPlayInBackground: false }).then(() => {
        if (!active || AppState.currentState !== 'active') return;
        player.loop = true;
        player.volume = volume;
        player.play();
        onPlaying(true);
      }).catch(() => {}); // Music is optional and should never block login.
    }
    const listener = AppState.addEventListener('change', update);
    update();
    return () => {
      active = false;
      listener.remove();
    };
  }, [fading, onPlaying, player]);
  return null;
}
