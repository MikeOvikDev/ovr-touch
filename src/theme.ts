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
    primary: "#141414",
    secondary: "#14141499",
    tertiary: "#14141466",
    onPrimary: "#fcfcfc",
    success: "#009957",
    warning: "#c27400",
    danger: "#c21d2e",
  },
  fill: {
    primary: "#070707",
    secondary: "#77777717",
    accentSubtle: "#1084fe17",
    successSubtle: "#00c97217",
    warningSubtle: "#ff980017",
    dangerSubtle: "#ff263c17",
  },
  border: {
    subtle: "#1414140d",
    default: "#14141426",
    strong: "#1414144d",
  },
  font: { family: FONT_FAMILY, mono: FONT_MONO },
  radius: RADIUS,
  dataviz: { categorical: ["#1084FE", "#FF9800", "#00BCA6"] },
};

const DARK: GrokTheme = {
  kind: "dark",
  bg: { base: "#070707", subtle: "#111111", elevated: "#181818" },
  text: {
    primary: "#fcfcfc",
    secondary: "#fcfcfc99",
    tertiary: "#fcfcfc66",
    onPrimary: "#141414",
    success: "#38d591",
    warning: "#ffaf38",
    danger: "#ff5667",
  },
  fill: {
    primary: "#fafafa",
    secondary: "#7777772c",
    accentSubtle: "#1084fe2c",
    successSubtle: "#00c9722c",
    warningSubtle: "#ff98002c",
    dangerSubtle: "#ff263c2c",
  },
  border: {
    subtle: "#fcfcfc0d",
    default: "#fcfcfc26",
    strong: "#fcfcfc4d",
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
