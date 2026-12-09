
"use client";

import type { CSSProperties } from "react";
import type { CaptionStylePreset } from "@/lib/timeline/types";
import styles from "./TemplateCard.module.css";

type TemplateCardProps = {
  preset: CaptionStylePreset;
  selected: boolean;
  onSelect: (presetId: string) => void;
};

/* Sample words displayed in the template previews */
const SAMPLE: [string, string] = ["Hello", "guys"];

/* Templates that use an active-word preview */
const HIGHLIGHT_IDS = new Set([
  "karaoke-gold",
  "foil-editorial",
  "clean-classic",
]);

/* Available preview colours */
const COLORS: Record<string, string> = {
  yellow: "#FFD400",
  white: "#FFFFFF",
  grey: "#8A8A8A",
  gray: "#8A8A8A",
  gold: "#E8C868",
  red: "#FF4D4D",
  green: "#4ADE80",
  blue: "#4DA3FF",
  pink: "#FF4FD8",
  orange: "#FF9F1C",
  purple: "#8B5CF6",
  cyan: "#22D3EE",
};

type Box = "dark" | "glass" | "pill" | "underline" | null;

type Look = {
  spoken: string;
  upcoming: string;
  box: Box;
  pop: boolean;
};

/* =========================================
   RESOLVE TEMPLATE APPEARANCE
========================================= */

function resolveLook(preset: CaptionStylePreset): Look {
  const id = preset.id;
  const description = (preset.description ?? "").toLowerCase();

  const accent = preset.highlightColor || "#FFD400";
  const text = preset.textColor || "#FFFFFF";

  let spoken = text;
  let upcoming = text;

  /*
   * Examples:
   * Words turn yellow as you speak
   * Grey words turn white as you speak
   */

  const turn = description.match(
    /(?:(\w+)\s+)?words?\s+turn\s+(\w+)/
  );

  if (turn) {
    const start = turn[1] ? COLORS[turn[1]] : undefined;
    const end = COLORS[turn[2]];

    upcoming = start ?? text;
    spoken = end ?? accent;
  } else if (
    HIGHLIGHT_IDS.has(id) ||
    preset.mode === "karaoke" ||
    preset.mode === "pill" ||
    preset.mode === "underline"
  ) {
    upcoming = accent;
  }

  /* Determine background treatment */

  let box: Box = null;

  if (
    /glass/.test(description) ||
    preset.mode === "glass"
  ) {
    box = "glass";
  } else if (
    /dark box|black box|boxed|\bbox\b/.test(description) ||
    preset.mode === "boxed" ||
    id === "clean-dark" ||
    id === "obsidian-frame" ||
    id === "champagne-ribbon"
  ) {
    box = "dark";
  } else if (
    /pill|highlight box/.test(description) ||
    preset.mode === "pill"
  ) {
    box = "pill";
  } else if (
    /underline/.test(description) ||
    preset.mode === "underline"
  ) {
    box = "underline";
  }

  const pop = /\bpops?\b/.test(description);

  return {
    spoken,
    upcoming,
    box,
    pop,
  };
}

/* =========================================
   TEMPLATE SAMPLE
========================================= */

function TemplateSample({
  preset,
}: {
  preset: CaptionStylePreset;
}) {
  const id = preset.id;
  const accent = preset.highlightColor || "#FFD400";

  const look = resolveLook(preset);

  const base: CSSProperties = {
    fontWeight: preset.weight ?? 800,
    textTransform: preset.uppercase ? "uppercase" : undefined,
  };

  let first: CSSProperties = {
    ...base,
    color: look.spoken,
  };

  let second: CSSProperties = {
    ...base,
    color: look.upcoming,
  };

  /* Special template appearances */

  switch (id) {
    case "clean-outline": {
      const outline =
        "-2px -2px 0 #000, " +
        "2px -2px 0 #000, " +
        "-2px 2px 0 #000, " +
        "2px 2px 0 #000";

      first = {
        ...first,
        textShadow: outline,
      };

      second = {
        ...second,
        textShadow: outline,
      };

      break;
    }

    case "neon-pop": {
      const glow = `0 0 6px ${accent}, 0 0 14px ${accent}`;

      first = {
        ...first,
        color: accent,
        textShadow: glow,
      };

      second = {
        ...second,
        color: accent,
        textShadow: glow,
      };

      break;
    }

    case "gradient-pop": {
      const gradient: CSSProperties = {
        background: "linear-gradient(90deg, #ff4fd8, #7c5cff)",
        WebkitBackgroundClip: "text",
        backgroundClip: "text",
        color: "transparent",
      };

      first = {
        ...first,
        ...gradient,
      };

      second = {
        ...second,
        ...gradient,
      };

      break;
    }

    case "mono-type": {
      first = {
        ...first,
        fontFamily: "ui-monospace, SFMono-Regular, monospace",
      };

      second = {
        ...second,
        fontFamily: "ui-monospace, SFMono-Regular, monospace",
        color: accent,
      };

      break;
    }

    case "pure-lucida": {
      first = {
        ...first,
        fontFamily: "'Lucida Sans', Arial, sans-serif",
      };

      second = {
        ...second,
        fontFamily: "'Lucida Sans', Arial, sans-serif",
      };

      break;
    }

    case "pure-white": {
      first = {
        ...first,
        color: "#FFFFFF",
      };

      second = {
        ...second,
        color: "#FFFFFF",
      };

      break;
    }
  }

  /* Apply box appearance to the upcoming word */

  if (look.box === "pill") {
    second = {
      ...second,
      color: "#111111",
      background: accent,
      padding: "0 7px",
      borderRadius: 6,
    };
  }

  if (look.box === "underline") {
    second = {
      ...second,
      borderBottom: `3px solid ${accent}`,
      paddingBottom: 1,
    };
  }

  /* Determine background class */

  const boxClass =
    look.box === "dark"
      ? styles.boxed
      : look.box === "glass"
        ? `${styles.boxed} ${styles.glass}`
        : "";

  return (
    <span
      className={`${styles.sample} ${boxClass}`}
      style={
        id === "obsidian-frame"
          ? { borderColor: accent }
          : undefined
      }
    >
      <span style={first}>{SAMPLE[0]}</span>{" "}

      <span
        className={look.pop ? styles.pop : undefined}
        style={second}
      >
        {SAMPLE[1]}
      </span>
    </span>
  );
}

/* =========================================
   TEMPLATE CARD COMPONENT
========================================= */

export function TemplateCard({
  preset,
  selected,
  onSelect,
}: TemplateCardProps) {
  return (
    <button
      type="button"
      className={`${styles.card} ${
        selected ? styles.selected : ""
      }`}
      aria-pressed={selected}
      aria-label={`${preset.label} template`}
      onClick={() => onSelect(preset.id)}
    >
      {/* Preview area */}

      <div className={styles.preview} aria-hidden="true">
        <TemplateSample preset={preset} />

        {/* Selected checkmark */}

        {selected && (
          <span className={styles.check}>
            ✓
          </span>
        )}
      </div>

      {/* Template information */}

      <div className={styles.meta}>
        <span className={styles.name}>
          {preset.label}
        </span>

        <span className={styles.desc}>
          {preset.description}
        </span>
      </div>
    </button>
  );
}
