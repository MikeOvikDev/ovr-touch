import { useEffect, useState } from "react";

export type ThemeKind = "light" | "dark";

export interface GrokTheme {
  kind: ThemeKind;
  bg: {
    base: string;
    subtle: string;
    elevated: string;
  };
  text: {
    primary: string;
    secondary: string;
    tertiary: string;
    onPrimary: string;
    success: string;
    warning: string;
    danger: string;
  };
  fill: {
    primary: string;
    secondary: string;
    accentSubtle: string;
    successSubtle: string;
    warningSubtle: string;
    dangerSubtle: string;
  };
  border: {
    subtle: string;
    default: string;
    strong: string;
  };
  font: {
    family: string;
    mono: string;
  };
  radius: {
    sm: number;
    md: number;
    lg: number;
    xl: number;
  };
  dataviz: {
    categorical: readonly string[];
  };
}

const FONT_FAMILY = '-apple-system, BlinkMacSystemFont, system-ui, "Segoe UI", sans-serif';
const FONT_MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

const RADIUS = { sm: 4, md: 8, lg: 12, xl: 16 } as const;

const LIGHT: GrokTheme = {
  kind: "light",
  bg: { base: "#fcfcfc", subtle: "#f7f7f7", elevated: "#fcfcfc" },
  text: {
    primary: "#0d0d0d",
    secondary: "#2a2a2a",
    tertiary: "#3d3d3d",
    onPrimary: "#ffffff",
    success: "#0b6b3a",
    warning: "#8a4b00",
    danger: "#9b1524",
  },
  fill: {
    primary: "#070707",
    secondary: "#ececec",
    accentSubtle: "#d6e9ff",
    successSubtle: "#d7f5e6",
    warningSubtle: "#ffe8c2",
    dangerSubtle: "#ffd6db",
  },
  border: {
    subtle: "#14141433",
    default: "#14141466",
    strong: "#141414",
  },
  font: { family: FONT_FAMILY, mono: FONT_MONO },
  radius: RADIUS,
  dataviz: { categorical: ["#1084FE", "#FF9800", "#00BCA6"] },
};

const DARK: GrokTheme = {
  kind: "dark",
  bg: { base: "#070707", subtle: "#111111", elevated: "#181818" },
  text: {
    primary: "#ffffff",
    secondary: "#f0f0f0",
    tertiary: "#d6d6d6",
    onPrimary: "#0d0d0d",
    success: "#5dffb0",
    warning: "#ffd27a",
    danger: "#ff8a96",
  },
  fill: {
    primary: "#fafafa",
    secondary: "#2a2a2a",
    accentSubtle: "#16375c",
    successSubtle: "#0d3d28",
    warningSubtle: "#4a3208",
    dangerSubtle: "#4a1218",
  },
  border: {
    subtle: "#fcfcfc55",
    default: "#fcfcfc99",
    strong: "#ffffff",
  },
  font: { family: FONT_FAMILY, mono: FONT_MONO },
  radius: RADIUS,
  dataviz: { categorical: ["#1084FE", "#FF9800", "#00BCA6"] },
};

function readKind(): ThemeKind {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function useGrokTheme(): GrokTheme {
  const [kind, setKind] = useState<ThemeKind>(readKind);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => setKind(media.matches ? "dark" : "light");
    onChange();
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  return kind === "dark" ? DARK : LIGHT;
}
