import { motion } from "framer-motion";
import { isUnreachable } from "../../api/client";
import { useMemo, useState, type ReactNode } from "react";
import type { NearbyLayerStatus, NearbySounds } from "../../hooks/useNearbySounds";
import type { SceneMusic } from "../../hooks/useSceneMusic";
import type { Settings, TextSize, TextSpeed } from "../../hooks/useSettings";
import type { VoiceOptions } from "../../hooks/useVoices";
import { MAX_NEARBY_VOLUME } from "../../lib/audio";
import { deviceIgnoresVoiceChoice, narrator, pickVoice, type NarratorVoice } from "../../lib/narrator";

const PREVIEW_LINE =
  "Beneath the Hollow Oak, something ancient stirs. Choose your path wisely, travellers — the darkness is listening.";

interface SettingsMenuProps {
  storyControl: number;
  richNarration: boolean;
  storyBusy: boolean;
  onStoryControl: (level: number) => void;
  onRichNarration: (rich: boolean) => void;
  settings: Settings;
  voices: VoiceOptions;
  /** The generated music of the tale being played. */
  music: SceneMusic;
  /** The generated nearby sounds of the current scene. */
  nearby: NearbySounds;
  onChange: (patch: Partial<Settings>) => void;
  onReset: () => void;
  onClose: () => void;
}

export function SettingsMenu({ storyControl, richNarration, storyBusy, onStoryControl, onRichNarration, settings, voices, music, nearby, onChange, onReset, onClose }: SettingsMenuProps) {
  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-stretch justify-center bg-ink/80 backdrop-blur-sm sm:items-center sm:p-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
    >
      <motion.div
        className="panel flex w-full max-w-2xl flex-col overflow-hidden rounded-none !bg-night-950 sm:max-h-[88vh] sm:rounded-xl"
        initial={{ y: 24 }}
        animate={{ y: 0 }}
        exit={{ y: 24 }}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-gold/15 px-5 py-4">
          <div>
            <p className="label">Eldoria</p>
            <h2 className="font-display text-xl tracking-wider text-gold-soft">Settings</h2>
          </div>
          <button className="btn-ghost !px-3 !py-1.5" onClick={onClose} aria-label="Close settings">
            ✕
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-7 overflow-y-auto px-5 py-5">
          <Section title="Story control">
            <label className="block text-sm text-parchment">Who guides this tale?
              <select className="mt-2 block w-full rounded border border-gold/30 bg-night-900 p-2" value={storyControl} disabled={storyBusy} onChange={(event) => onStoryControl(Number(event.target.value))}>
                <option value={1}>1 · You are the DM</option><option value={2}>2 · You lead, AI adds touches</option><option value={3}>3 · Shared storytelling</option><option value={4}>4 · AI leads, you steer</option><option value={5}>5 · AI is the DM</option>
              </select>
            </label><p className="mt-2 text-xs text-mist">Saved with this adventure. Changes apply to the next turn; existing story stays as written. Levels 1–3 require your next-chapter direction.</p>
            <label className="mt-4 flex items-start gap-3 text-sm text-parchment">
              <input type="checkbox" className="mt-1" checked={richNarration} disabled={storyBusy} onChange={(event) => onRichNarration(event.target.checked)} />
              <span>Rich narration<span className="block text-xs text-mist">The local AI writes each turn's story in full prose. Livelier, but turns take about 7–17 seconds instead of 2–6. Applies at story control 3–5; at 1–2 you lead the story.</span></span>
            </label>
          </Section>
          <NarratorSection settings={settings} voices={voices} onChange={onChange} />

          <Section title="Reading">
            <Row label="Text reveal speed">
              <Segmented<TextSpeed>
                value={settings.textSpeed}
                options={[
                  ["cinematic", "Cinematic"],
                  ["fast", "Fast"],
                  ["instant", "Instant"],
                ]}
                onChange={(textSpeed) => onChange({ textSpeed })}
              />
            </Row>
            <Row label="Text size">
              <Segmented<TextSize>
                value={settings.textSize}
                options={[
                  ["small", "A"],
                  ["medium", "A+"],
                  ["large", "A++"],
                ]}
                onChange={(textSize) => onChange({ textSize })}
              />
            </Row>
            <Toggle
              label="Show “What just happened” after each turn"
              hint="A short recap of the turn's outcome and what was said."
              checked={settings.showTurnRecap}
              onChange={(showTurnRecap) => onChange({ showTurnRecap })}
            />
          </Section>

          <Section title="Sound">
            <Toggle label="Ambient sound & effects" checked={settings.audioEnabled} onChange={(audioEnabled) => onChange({ audioEnabled })} />
            <Slider label="Sound volume" value={settings.volume} min={0} max={1} step={0.05} onChange={(volume) => onChange({ volume })} format={percent} />
            <MusicControls settings={settings} music={music} onChange={onChange} />
            <NearbySoundControls settings={settings} nearby={nearby} onChange={onChange} />
          </Section>

          <Section title="Display & gameplay">
            <Toggle label="Animated dice rolls" checked={settings.diceAnimations} onChange={(diceAnimations) => onChange({ diceAnimations })} />
            <Toggle
              label="Reduce motion"
              hint="Calmer scenes: no drifting fog, floating motes or zooms."
              checked={settings.reduceMotion}
              onChange={(reduceMotion) => onChange({ reduceMotion })}
            />
          </Section>
        </div>

        <footer className="flex items-center justify-between gap-3 border-t border-gold/15 px-5 py-3">
          <button className="text-xs text-mist underline-offset-4 hover:text-parchment hover:underline" onClick={onReset}>
            Restore defaults
          </button>
          <button className="btn-gold !px-6 !py-2" onClick={onClose}>
            Done
          </button>
        </footer>
      </motion.div>
    </motion.div>
  );
}

const MUSIC_STATUS: Record<SceneMusic["status"], string> = {
  unavailable: "The server has no music generator set up, so the ambient sound plays instead.",
  off: "Music is off. The ambient sound plays instead.",
  composing: "Composing a track for this place. The ambient sound plays until it is ready.",
  playing: "Playing the track composed for this place.",
  failed: "The last track could not be composed. The ambient sound plays instead; you can ask for another.",
};

/** Generated music: on or off, what it is doing, and a way to ask for a different piece. */
function MusicControls({ settings, music, onChange }: { settings: Settings; music: SceneMusic; onChange: (patch: Partial<Settings>) => void }) {
  const [direction, setDirection] = useState(music.direction);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const available = music.status !== "unavailable";
  const usable = available && settings.audioEnabled && settings.musicEnabled;

  const compose = async () => {
    if (asking) return;
    setAsking(true);
    setProblem(null);
    try {
      await music.composeAnother(direction.trim());
    } catch (error) {
      if (!isUnreachable(error)) setProblem(error instanceof Error ? error.message : "The new track could not be requested.");
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="space-y-3">
      <Toggle
        label="Music composed for each place"
        hint="Each place and each fight gets its own piece, written by the music generator on your server and reused when you return."
        checked={settings.musicEnabled && available}
        onChange={(musicEnabled) => available && onChange({ musicEnabled })}
      />
      <p className="text-[0.75rem] leading-snug text-mist" role="status">
        {settings.audioEnabled || !available ? MUSIC_STATUS[music.status] : "Sound is switched off above, so no music plays."}
      </p>
      {usable && (
        <Slider label="Music volume" value={settings.musicVolume} min={0} max={1} step={0.05} onChange={(musicVolume) => onChange({ musicVolume })} format={percent} />
      )}
      {usable && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            className="input min-w-0 flex-1"
            value={direction}
            maxLength={300}
            placeholder="Optional: what you want to hear (slower, more harp, no drums)"
            aria-label="Describe the music you want"
            onChange={(event) => setDirection(event.target.value)}
            onKeyDown={(event) => event.key === "Enter" && void compose()}
          />
          <button className="btn-ghost shrink-0" disabled={asking} onClick={() => void compose()}>
            {asking ? "Asking…" : "Compose another"}
          </button>
        </div>
      )}
      {problem && <p className="text-[0.75rem] text-ember" role="alert">{problem}</p>}
    </div>
  );
}

const NEARBY_LAYER_STATUS: Record<NearbyLayerStatus, string> = {
  making: "being made…",
  checking: "checking…",
  playing: "playing",
  failed: "could not be made",
};

/** Nearby sounds: on or off, which sounds this scene has, and a way to have one made again. */
function NearbySoundControls({ settings, nearby, onChange }: { settings: Settings; nearby: NearbySounds; onChange: (patch: Partial<Settings>) => void }) {
  const available = nearby.status !== "unavailable";
  const usable = available && settings.audioEnabled && settings.nearbySoundsEnabled;
  const [editing, setEditing] = useState<string | null>(null);
  const [direction, setDirection] = useState("");
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const open = (layerId: string, current: string) => {
    setEditing(editing === layerId ? null : layerId);
    setDirection(current);
    setProblem(null);
  };

  const makeAgain = async (layerId: string) => {
    if (asking) return;
    setAsking(true);
    setProblem(null);
    try {
      await nearby.makeAgain(layerId, direction.trim());
      setEditing(null);
    } catch (error) {
      if (!isUnreachable(error)) setProblem(error instanceof Error ? error.message : "The sound could not be requested.");
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="space-y-3">
      <Toggle
        label="Nearby sounds"
        hint="Sounds of the place itself, like voices in a tavern or dripping water in a cave, made by the sound generator on your server and reused everywhere they fit."
        checked={settings.nearbySoundsEnabled && available}
        onChange={(nearbySoundsEnabled) => available && onChange({ nearbySoundsEnabled })}
      />
      <p className="text-[0.75rem] leading-snug text-mist" role="status">
        {!available
          ? "The server has no sound generator set up."
          : !settings.audioEnabled
            ? "Sound is switched off above, so no nearby sounds play."
            : !settings.nearbySoundsEnabled
              ? "Nearby sounds are off."
              : nearby.layers.length === 0
                ? "This place has no nearby sounds."
                : "Sounds of this place:"}
      </p>
      {usable && nearby.layers.length > 0 && (
        <ul className="space-y-1.5" aria-label="Nearby sounds of this place">
          {nearby.layers.map((layer) => (
            <li key={layer.id} className="rounded-lg border border-white/5 bg-ink/40 px-3 py-2">
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0">
                  <span className="block truncate text-sm text-parchment">{layer.label}</span>
                  <span className="block text-[0.68rem] text-mist">
                    {NEARBY_LAYER_STATUS[layer.status]}
                    {layer.direction ? " · your version" : ""}
                  </span>
                </span>
                <button
                  className="btn-ghost shrink-0 !px-2.5 !py-1 text-xs"
                  aria-expanded={editing === layer.id}
                  onClick={() => open(layer.id, layer.direction)}
                >
                  Make again
                </button>
              </div>
              <div className="mt-2">
                <Slider
                  label={`${layer.label} volume`}
                  value={settings.nearbyVolumes[layer.id] ?? 1}
                  min={0}
                  max={MAX_NEARBY_VOLUME}
                  step={0.05}
                  onChange={(level) => onChange({ nearbyVolumes: { ...settings.nearbyVolumes, [layer.id]: level } })}
                  format={percent}
                />
              </div>
              {editing === layer.id && (
                <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                  <input
                    className="input min-w-0 flex-1"
                    value={direction}
                    maxLength={200}
                    autoFocus
                    placeholder="Describe the sound you want (steady rain on the roof)"
                    aria-label="Describe the sound you want"
                    onChange={(event) => setDirection(event.target.value)}
                    onKeyDown={(event) => event.key === "Enter" && void makeAgain(layer.id)}
                  />
                  <button className="btn-ghost shrink-0" disabled={asking} onClick={() => void makeAgain(layer.id)}>
                    {asking ? "Asking…" : "Make it"}
                  </button>
                </div>
              )}
              {editing === layer.id && (
                <p className="mt-1 text-[0.68rem] text-mist">Your words name the sound and replace it. Leave this empty for a fresh take of the usual sound.</p>
              )}
            </li>
          ))}
        </ul>
      )}
      {problem && <p className="text-[0.75rem] text-ember" role="alert">{problem}</p>}
    </div>
  );
}

function NarratorSection({ settings, voices, onChange }: { settings: Settings; voices: VoiceOptions; onChange: (patch: Partial<Settings>) => void }) {
  const [filter, setFilter] = useState<"female" | "male" | "all">(settings.voiceGender);
  const [englishOnly, setEnglishOnly] = useState(true);
  const cloud = settings.narratorSource === "cloud";
  const pool = cloud ? voices.cloudVoices : voices.deviceVoices;
  const selectedId = cloud ? settings.cloudVoiceId : settings.deviceVoiceId;

  const { visible, genderUnknown } = useMemo(() => {
    let list = pool;
    if (!cloud && englishOnly) list = list.filter((v) => v.lang.toLowerCase().startsWith("en"));
    let unknown = false;
    if (filter !== "all") {
      const matching = list.filter((v) => v.gender === filter);
      // Many phone voices have names that do not reveal a gender; show those rather than nothing.
      unknown = matching.length === 0;
      list = unknown ? list.filter((v) => v.gender === "unknown" || v.gender === "neutral") : matching;
    }
    const sorted = [...list].sort((a, b) => Number(!!b.natural) - Number(!!a.natural) || a.label.localeCompare(b.label));
    return { visible: sorted, genderUnknown: unknown && sorted.length > 0 };
  }, [pool, cloud, englishOnly, filter]);
  const onlyOneDeviceVoice = !cloud && pool.length === 1;
  // Robotic voices are hidden whenever natural ones exist; this browser has none.
  const onlyBasicVoices = !cloud && pool.length > 0 && pool.every((v) => v.quality === "basic");
  const choiceMayBeIgnored = !cloud && pool.length > 1 && deviceIgnoresVoiceChoice();

  const select = (voice: NarratorVoice) => onChange(cloud ? { cloudVoiceId: voice.id } : { deviceVoiceId: voice.id });

  const chooseGender = (gender: "female" | "male" | "all") => {
    setFilter(gender);
    if (gender === "all") return;
    const patch: Partial<Settings> = { voiceGender: gender };
    const current = pool.find((v) => v.id === selectedId);
    if (!current || current.gender !== gender) {
      const pick = pickVoice(pool, gender);
      if (pick) Object.assign(patch, cloud ? { cloudVoiceId: pick.id } : { deviceVoiceId: pick.id });
    }
    onChange(patch);
  };

  const preview = (voice: NarratorVoice) =>
    narrator.speakNow(PREVIEW_LINE, {
      source: voice.source,
      deviceVoiceId: voice.source === "device" ? voice.id : settings.deviceVoiceId,
      cloudVoiceId: voice.source === "cloud" ? voice.id : settings.cloudVoiceId,
    });

  return (
    <Section title="Narrator voice">
      <Toggle
        label="Narrate the story aloud"
        hint="A single narrator reads the story and, optionally, what characters say."
        checked={settings.narratorEnabled}
        onChange={(narratorEnabled) => onChange({ narratorEnabled })}
      />

      <div className={settings.narratorEnabled ? "space-y-4" : "pointer-events-none space-y-4 opacity-40"}>
        <Row label="Voice source">
          <Segmented<"device" | "cloud">
            value={settings.narratorSource}
            options={[
              ["device", "Device voices"],
              ["cloud", "AI voices"],
            ]}
            disabled={voices.cloudAvailable ? [] : ["cloud"]}
            onChange={(narratorSource) => onChange({ narratorSource, narratorSourceChosen: true })}
          />
        </Row>
        {!voices.cloudAvailable && (
          <p className="-mt-2 text-[0.72rem] leading-snug text-mist">
            Natural AI narrators (ElevenLabs or OpenAI) switch on automatically once the server has a key: add{" "}
            <code className="text-gold-soft">ELEVENLABS_API_KEY</code> or <code className="text-gold-soft">OPENAI_API_KEY</code> to{" "}
            <code className="text-gold-soft">backend/.env</code> and restart the backend. Until then, your device's built-in voices are used.
          </p>
        )}

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Segmented<"female" | "male" | "all">
              value={filter}
              options={[
                ["female", "Female"],
                ["male", "Male"],
                ["all", "All voices"],
              ]}
              onChange={chooseGender}
            />
            {!cloud && (
              <label className="flex items-center gap-2 text-xs text-mist">
                <input type="checkbox" checked={englishOnly} onChange={(e) => setEnglishOnly(e.target.checked)} className="accent-[#c9a14a]" />
                English only
              </label>
            )}
          </div>

          {onlyBasicVoices && (
            <p className="mt-3 text-[0.75rem] leading-snug text-mist" role="note">
              This browser offers only older, robotic-sounding voices. For natural ones, play in Microsoft Edge or Chrome, on a
              phone, or in Safari after downloading an enhanced voice in the system settings.
            </p>
          )}
          {onlyOneDeviceVoice && (
            <p className="mt-3 text-[0.75rem] leading-snug text-mist" role="note">
              This browser offers only one voice, so there is nothing to choose between here. Other browsers or devices may offer more.
            </p>
          )}
          {choiceMayBeIgnored && (
            <p className="mt-3 text-[0.75rem] leading-snug text-mist" role="note">
              On Android, the browser often reads with the phone&apos;s own voice whatever you pick below, so several choices can sound
              the same. To change it, use the text-to-speech settings in Android&apos;s Settings app.
            </p>
          )}
          {genderUnknown && (
            <p className="mt-3 text-[0.75rem] leading-snug text-mist" role="note">
              This device does not say which of its voices are female or male, so all of them are shown.
            </p>
          )}
          <ul className="mt-3 max-h-64 space-y-1.5 overflow-y-auto pr-1" role="radiogroup" aria-label="Narrator voice">
            {visible.length === 0 && (
              <li className="rounded border border-white/5 bg-ink/40 px-3 py-3 text-sm text-mist">
                {pool.length === 0 ? "Loading voices… (this browser may not offer any)" : "No voices match this filter. Try “All voices”."}
              </li>
            )}
            {visible.map((voice) => {
              const selected = voice.id === selectedId;
              return (
                <li key={voice.id}>
                  <div
                    className={`flex items-center gap-3 rounded-lg border px-3 py-2 transition ${
                      selected ? "border-gold/60 bg-gold/10" : "border-white/5 bg-ink/40 hover:border-gold/30"
                    }`}
                  >
                    <button className="flex min-w-0 flex-1 items-center gap-3 text-left" role="radio" aria-checked={selected} onClick={() => select(voice)}>
                      <span className={`h-3.5 w-3.5 shrink-0 rounded-full border ${selected ? "border-gold bg-gold" : "border-mist/60"}`} />
                      <span className="min-w-0">
                        <span className="block truncate text-sm text-parchment">{voice.label}</span>
                        <span className="block text-[0.68rem] text-mist">
                          {voice.recommended && <span className="mr-1 text-gold-soft">★ Narrator pick ·</span>}
                          {voice.provider === "elevenlabs" ? "ElevenLabs · " : voice.provider === "openai" ? "OpenAI · " : ""}
                          {voice.description ?? voice.lang}
                          {voice.gender !== "unknown" ? ` · ${voice.gender}` : ""}
                          {voice.natural ? " · natural" : ""}
                        </span>
                      </span>
                    </button>
                    <button className="btn-ghost shrink-0 !px-2.5 !py-1 text-xs" onClick={() => preview(voice)} aria-label={`Preview ${voice.label}`}>
                      ▶ Listen
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <Slider label="Speaking speed" value={settings.narratorRate} min={0.7} max={1.3} step={0.05} onChange={(narratorRate) => onChange({ narratorRate })} format={(v) => `${v.toFixed(2)}×`} />
        {!cloud && (
          <>
            <Slider label="Pitch" value={settings.narratorPitch} min={0.6} max={1.4} step={0.05} onChange={(narratorPitch) => onChange({ narratorPitch })} format={(v) => v.toFixed(2)} />
            {Math.abs(settings.narratorPitch - 1) >= 0.15 && (
              <p className="-mt-2 text-[0.72rem] leading-snug text-mist">
                A pitch far from 1.00 changes every voice: high values can make an adult voice sound like a child.{" "}
                <button className="text-gold-soft underline" onClick={() => onChange({ narratorPitch: 1 })}>Reset to 1.00</button>
              </p>
            )}
          </>
        )}
        <Slider label="Narrator volume" value={settings.narratorVolume} min={0} max={1} step={0.05} onChange={(narratorVolume) => onChange({ narratorVolume })} format={percent} />
        <Toggle
          label="Also read character dialogue"
          hint="The narrator voices NPC lines too, e.g. “Queen Ysolde says…”."
          checked={settings.readDialogue}
          onChange={(readDialogue) => onChange({ readDialogue })}
        />
      </div>
    </Section>
  );
}

function percent(value: number) {
  return `${Math.round(value * 100)}%`;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="label mb-3">{title}</h3>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-sm text-parchment">{label}</span>
      {children}
    </div>
  );
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <button className="flex w-full items-center justify-between gap-4 text-left" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}>
      <span>
        <span className="block text-sm text-parchment">{label}</span>
        {hint && <span className="block text-[0.72rem] leading-snug text-mist">{hint}</span>}
      </span>
      <span className={`relative h-6 w-11 shrink-0 rounded-full border transition ${checked ? "border-gold/70 bg-gold/40" : "border-white/15 bg-ink"}`}>
        <span className={`absolute top-0.5 h-[1.1rem] w-[1.1rem] rounded-full transition-all ${checked ? "left-[1.35rem] bg-gold-soft" : "left-0.5 bg-mist/70"}`} />
      </span>
    </button>
  );
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
  disabled = [],
}: {
  value: T;
  options: [T, string][];
  onChange: (value: T) => void;
  disabled?: T[];
}) {
  return (
    <div className="inline-flex rounded-lg border border-white/10 bg-ink/60 p-0.5">
      {options.map(([option, label]) => (
        <button
          key={option}
          disabled={disabled.includes(option)}
          className={`rounded-md px-3 py-1.5 text-xs transition disabled:cursor-not-allowed disabled:opacity-35 ${
            value === option ? "bg-gold/25 text-gold-soft" : "text-mist hover:text-parchment"
          }`}
          onClick={() => onChange(option)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  format,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  format: (value: number) => string;
}) {
  return (
    <label className="block">
      <span className="flex justify-between text-sm text-parchment">
        {label}
        <span className="tabular-nums text-mist">{format(value)}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-1.5 w-full accent-[#c9a14a]" />
    </label>
  );
}
