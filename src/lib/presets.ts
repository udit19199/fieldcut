export interface CameraPreset {
  id: string;
  label: string;
  phrase: string;
}

export const CAMERA_PRESETS: CameraPreset[] = [
  { id: "dolly-in", label: "Dolly in", phrase: "slow dolly in toward the subject" },
  { id: "dolly-out", label: "Dolly out", phrase: "slow dolly out revealing the scene" },
  { id: "orbit", label: "Orbit", phrase: "camera orbits smoothly around the subject" },
  { id: "crash-zoom", label: "Crash zoom", phrase: "sudden crash zoom onto the subject" },
  { id: "handheld", label: "Handheld", phrase: "handheld camera with natural shake" },
  { id: "crane-up", label: "Crane up", phrase: "crane shot rising up and away" },
  { id: "whip-pan", label: "Whip pan", phrase: "fast whip pan to the right" },
  { id: "tracking", label: "Tracking", phrase: "tracking shot following the subject" },
  { id: "tilt-down", label: "Tilt down", phrase: "camera tilts down slowly" },
  { id: "rack-focus", label: "Rack focus", phrase: "rack focus from the foreground to the subject" },
];

export function withPreset(prompt: string, previous: CameraPreset | null, next: CameraPreset | null): string {
  const stripped = previous
    ? prompt.replace(`, ${previous.phrase}`, "").replace(previous.phrase, "")
    : prompt;
  const base = stripped.replace(/[,.\s]+$/, "").trim();
  if (!next) {
    return base;
  }
  return base ? `${base}, ${next.phrase}` : next.phrase;
}
