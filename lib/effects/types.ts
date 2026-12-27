export type EffectType = "title" | "progress" | "zoom";

type VideoEffectBase = {
  id: string;
  type: EffectType;
  /** Start time in seconds. */
  start: number;
  /** Duration in seconds. */
  duration: number;
};

export type TitleEffect = VideoEffectBase & {
  type: "title";
  text: string;
  /** CSS color for the title box/text accent. */
  color: string;
};

export type ProgressEffect = VideoEffectBase & {
  type: "progress";
  /** CSS color for the progress fill. */
  color: string;
};

export type ZoomEffect = VideoEffectBase & {
  type: "zoom";
  /** Peak zoom scale (e.g. 1.12). */
  scale: number;
};

export type VideoEffect = TitleEffect | ProgressEffect | ZoomEffect;

export const DEFAULT_TITLE_EFFECT: Omit<TitleEffect, "id" | "start"> = {
  type: "title",
  duration: 2,
  text: "Title",
  color: "#D97757",
};

export const DEFAULT_PROGRESS_EFFECT: Omit<ProgressEffect, "id" | "start"> = {
  type: "progress",
  duration: 3,
  color: "#D97757",
};

export const DEFAULT_ZOOM_EFFECT: Omit<ZoomEffect, "id" | "start"> = {
  type: "zoom",
  duration: 1.2,
  scale: 1.12,
};

export function isVideoEffect(value: unknown): value is VideoEffect {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  if (typeof v.id !== "string" || typeof v.start !== "number" || typeof v.duration !== "number") return false;
  if (v.type === "title") return typeof v.text === "string" && typeof v.color === "string";
  if (v.type === "progress") return typeof v.color === "string";
  if (v.type === "zoom") return typeof v.scale === "number";
  return false;
}
