"use client";
import { useEffect, useId, useRef, useState } from "react";

type Option = { value: string; label: string; note?: string };
type Props = { value: string; options: Option[]; onChange: (v: string) => void; label?: string };

export default function PanelSelect({ value, options, onChange, label }: Props) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [placement, setPlacement] = useState<{ up: boolean; max: number }>({ up: false, max: 280 });
  const [buttonFocused, setButtonFocused] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listboxId = useId();

  const selectedIndex = Math.max(0, options.findIndex((o) => o.value === value));

  const updatePlacement = () => {
    const r = rootRef.current?.getBoundingClientRect();
    if (!r) return;
    const timeline = document.querySelector("[data-timeline]");
    const floor = timeline ? timeline.getBoundingClientRect().top : window.innerHeight;
    const below = floor - r.bottom - 8;
    const above = r.top - 8;
    const up = below < 180 && above > below;
    setPlacement({ up, max: Math.max(120, Math.min(280, up ? above : below)) });
  };

  const openMenu = (nextIndex = selectedIndex) => {
    updatePlacement();
    setActiveIndex(nextIndex);
    setOpen(true);
  };
  const closeMenu = (focusButton = true) => {
    setOpen(false);
    if (focusButton) requestAnimationFrame(() => buttonRef.current?.focus());
  };
  const selectIndex = (idx: number) => {
    const opt = options[idx];
    if (!opt) return;
    onChange(opt.value);
    closeMenu(true);
  };

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) closeMenu(false);
    };
    const onResize = () => updatePlacement();
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("resize", onResize);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-idx="${activeIndex}"]`);
    el?.scrollIntoView?.({ block: "nearest" });
  }, [open, activeIndex]);

  const onButtonKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        openMenu(e.key === "ArrowUp" ? options.length - 1 : selectedIndex);
      } else {
        setActiveIndex((i) => {
          const base = i < 0 ? selectedIndex : i;
          return e.key === "ArrowDown" ? Math.min(options.length - 1, base + 1) : Math.max(0, base - 1);
        });
      }
      return;
    }
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (!open) openMenu(selectedIndex);
      else if (activeIndex >= 0) selectIndex(activeIndex);
      return;
    }
    if (e.key === "Escape" && open) {
      e.preventDefault();
      closeMenu(true);
    }
  };

  const onListKeyDown = (e: React.KeyboardEvent<HTMLUListElement>) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setActiveIndex((i) => Math.min(options.length - 1, (i < 0 ? selectedIndex : i) + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActiveIndex((i) => Math.max(0, (i < 0 ? selectedIndex : i) - 1)); }
    else if (e.key === "Home") { e.preventDefault(); setActiveIndex(0); }
    else if (e.key === "End") { e.preventDefault(); setActiveIndex(options.length - 1); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (activeIndex >= 0) selectIndex(activeIndex); }
    else if (e.key === "Escape") { e.preventDefault(); closeMenu(true); }
    else if (e.key === "Tab") { closeMenu(false); }
  };

  const selected = options[selectedIndex];
  return (
    <div ref={rootRef} style={{ position: "relative" }}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => (open ? closeMenu(true) : openMenu(selectedIndex))}
        onKeyDown={onButtonKeyDown}
        onFocus={() => setButtonFocused(true)}
        onBlur={() => setButtonFocused(false)}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        style={{
          width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10,
          padding: "12px 16px", minHeight: 44,
          background: "#1c1a17", color: "#f3efe8", border: "1px solid rgba(245,204,106,0.75)",
          borderRadius: 14, cursor: "pointer", transition: "border-color 160ms ease, box-shadow 160ms ease, background-color 160ms ease",
          boxShadow: open || buttonFocused ? "0 0 0 2px rgba(245,204,106,0.18)" : "none",
          outline: buttonFocused && !open ? "1px solid rgba(245,204,106,0.35)" : "none",
          outlineOffset: 2,
        }}
      >
        <span style={{ fontSize: 14, lineHeight: 1.2, textAlign: "left" }}>{selected?.label ?? value}</span>
        <span aria-hidden style={{ color: "#f5cc6a", transform: open ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 160ms ease", fontSize: 12 }}>▾</span>
      </button>

      {open && (
        <ul
          ref={listRef}
          id={listboxId}
          role="listbox"
          aria-label={label}
          tabIndex={-1}
          onKeyDown={onListKeyDown}
          style={{
            position: "absolute", left: 0, right: 0, zIndex: 60, margin: 0, padding: 6,
            listStyle: "none", overflowY: "auto", maxHeight: placement.max,
            background: "#171513", border: "1px solid #3a352d", borderRadius: 14,
            boxShadow: "0 12px 28px rgba(0,0,0,0.35)",
            ...(placement.up ? { bottom: "calc(100% + 6px)" } : { top: "calc(100% + 6px)" }),
          }}
        >
          {options.map((o, idx) => {
            const isSelected = o.value === value;
            const isActive = idx === activeIndex;
            return (
              <li key={o.value} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  data-idx={idx}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onFocus={() => setActiveIndex(idx)}
                  onClick={() => selectIndex(idx)}
                  style={{
                    width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10,
                    textAlign: "left", padding: "10px 12px", minHeight: 40,
                    border: 0, borderRadius: 10, cursor: "pointer",
                    background: isSelected ? "rgba(245,204,106,0.14)" : isActive ? "rgba(255,255,255,0.06)" : "transparent",
                    color: isSelected ? "#f5cc6a" : isActive ? "#f6f2ea" : "#e7e2da",
                    transition: "background-color 160ms ease, color 160ms ease",
                    outline: isActive ? "1px solid rgba(245,204,106,0.28)" : "1px solid transparent",
                    outlineOffset: -1,
                  }}
                >
                  <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    <span style={{ fontSize: 14, lineHeight: 1.2 }}>{o.label}</span>
                    {o.note ? <span style={{ fontSize: 11, lineHeight: 1.3, color: isSelected ? "rgba(245,204,106,0.78)" : "#a9a29a" }}>{o.note}</span> : null}
                  </span>
                  <span aria-hidden style={{ width: 16, color: "#f5cc6a", fontSize: 12, flex: "0 0 16px", textAlign: "center" }}>
                    {isSelected ? "✓" : ""}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
