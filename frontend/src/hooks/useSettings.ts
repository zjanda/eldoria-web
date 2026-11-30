import { useCallback, useEffect, useState } from "react";
import { audio } from "../lib/audio";
import { narrator, type VoiceSource } from "../lib/narrator";

export type TextSpeed = "cinematic" | "fast" | "instant";
export type TextSize = "small" | "medium" | "large";
export type VoiceGenderPreference = "female" | "male";

export interface Settings {
  // Narrator voice
  narratorEnabled: boolean;
  narratorSource: VoiceSource;
  /** True once the player picks a source themselves; until then AI voices are preferred. */
  narratorSourceChosen: boolean;
  voiceGender: VoiceGenderPreference;
  deviceVoiceId: string | null;
  cloudVoiceId: string;
  narratorRate: number;
  narratorPitch: number;
  narratorVolume: number;
  readDialogue: boolean;
  // Reading
  textSpeed: TextSpeed;
  textSize: TextSize;
  showTurnRecap: boolean;
  // Sound
  audioEnabled: boolean;
  volume: number;
  /** Play music composed for each place, where the server has a music generator. */
  musicEnabled: boolean;
  /** Level of the composed music alone (0 to 1), applied before the sound volume. */
  musicVolume: number;
  /** Play generated nearby sounds (tavern murmur, cave drips) under the music and ambience. */
  nearbySoundsEnabled: boolean;
  /** The player's level for each nearby sound by id (1 = normal); sounds not listed play at 1. */
  nearbyVolumes: Record<string, number>;
  // Display & gameplay
  diceAnimations: boolean;
  reduceMotion: boolean;
}

const STORAGE_KEY = "eldoria.settings.v1";
// One-time migration: the narrator used to default to on; switch it off once for existing players.
const NARRATOR_OFF_MIGRATION_KEY = "eldoria.migrations.narratorOff";
export const DEFAULT_SETTINGS: Settings = {
  narratorEnabled: false,
  narratorSource: "device",
  narratorSourceChosen: false,
  voiceGender: "male",
  deviceVoiceId: null,
  cloudVoiceId: "",
  narratorRate: 0.95,
  narratorPitch: 1,
  narratorVolume: 1,
  readDialogue: true,
  textSpeed: "cinematic",
  textSize: "medium",
  showTurnRecap: true,
  audioEnabled: true,
  volume: 0.6,
  musicEnabled: true,
  musicVolume: 1,
  nearbySoundsEnabled: true,
  nearbyVolumes: {},
  diceAnimations: true,
  reduceMotion: false,
};

/** Runs once at module load (not inside React, whose dev mode double-invokes initialisers). */
function migrateNarratorOff() {
  try {
    if (window.localStorage.getItem(NARRATOR_OFF_MIGRATION_KEY)) return;
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...JSON.parse(raw), narratorEnabled: false }));
    window.localStorage.setItem(NARRATOR_OFF_MIGRATION_KEY, "1");
  } catch {
    /* storage unavailable: defaults already have the narrator off */
  }
}
migrateNarratorOff();

/**
 * Saved settings laid over the defaults. Older saves lack newer fields, which keep their defaults;
 * a music level that is not a usable number falls back to the default, and one out of range is clamped.
 */
export function settingsFromSaved(raw: string | null): Settings {
  if (!raw) return DEFAULT_SETTINGS;
  const merged: Settings = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  const savedMusicVolume: unknown = merged.musicVolume;
  const musicVolume =
    typeof savedMusicVolume === "number" && Number.isFinite(savedMusicVolume)
      ? Math.min(1, Math.max(0, savedMusicVolume))
      : DEFAULT_SETTINGS.musicVolume;
  return { ...merged, musicVolume };
}

function readSettings(): Settings {
  try {
    return settingsFromSaved(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function useSettings() {
  const [settings, setSettings] = useState<Settings>(readSettings);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      /* storage unavailable: settings stay in memory */
    }
    audio.setVolume(settings.volume);
    audio.setMusicVolume(settings.musicVolume);
    narrator.configure({
      enabled: settings.narratorEnabled,
      source: settings.narratorSource,
      deviceVoiceId: settings.deviceVoiceId,
      cloudVoiceId: settings.cloudVoiceId,
      rate: settings.narratorRate,
      pitch: settings.narratorPitch,
      volume: settings.narratorVolume,
    });
  }, [settings]);

  const update = useCallback((patch: Partial<Settings>) => setSettings((current) => ({ ...current, ...patch })), []);
  const reset = useCallback(() => setSettings(DEFAULT_SETTINGS), []);
  return { settings, update, reset };
}
