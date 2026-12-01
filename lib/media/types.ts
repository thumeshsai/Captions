import type { MediaKind } from "./validate";

export type MediaSelection = {
  file: File;
  url: string;
  durationSec: number;
  kind: MediaKind;
};
