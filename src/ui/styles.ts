import type { CSSProperties } from "react";
import type { GrokTheme } from "../theme";

export function shellStyle(theme: GrokTheme, inMatch: boolean): CSSProperties {
  return {
    background: theme.bg.base,
    color: theme.text.primary,
    fontFamily: theme.font.family,
    minHeight: "100dvh",
    paddingTop: inMatch ? 0 : "max(12px, env(safe-area-inset-top))",
    paddingRight: "max(12px, env(safe-area-inset-right))",
    paddingBottom: "max(32px, env(safe-area-inset-bottom))",
    paddingLeft: "max(12px, env(safe-area-inset-left))",
    boxSizing: "border-box",
  };
}

export const phoneStyle: CSSProperties = {
  width: "100%",
  maxWidth: 1280,
  margin: "0 auto",
  display: "flex",
  flexDirection: "column",
  gap: 12,
};

export function cardStyle(theme: GrokTheme): CSSProperties {
  return {
    background: theme.bg.elevated,
    border: "1px solid " + theme.border.default,
    borderRadius: theme.radius.xl,
    padding: 14,
  };
}

export function btnBase(theme: GrokTheme): CSSProperties {
  return {
    minHeight: 56,
    minWidth: 44,
    borderRadius: theme.radius.lg,
    border: "1px solid " + theme.border.strong,
    background: theme.bg.subtle,
    color: theme.text.primary,
    fontSize: 16,
    fontWeight: 600,
    cursor: "pointer",
    padding: "10px 12px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    textAlign: "center",
    userSelect: "none",
  };
}
