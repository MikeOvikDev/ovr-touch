import { ClockBar } from "./components/ClockBar";
import { ClockSourceCard } from "./components/ClockSourceCard";
import { DemoHeader } from "./components/DemoHeader";
import { PilotBanner } from "./pilot/PilotBanner";
import { PwaUpdateBar } from "./components/PwaUpdateBar";
import { SyncBar } from "./components/SyncBar";
import { TabNav } from "./components/TabNav";
import { MatchUiProvider, useMatchUi } from "./state/MatchUiContext";
import { BoxView } from "./views/BoxView";
import { ClockModeCard } from "./views/ClockModeCard";
import { EndView } from "./views/EndView";
import { IntroView } from "./views/IntroView";
import { LineupView } from "./views/LineupView";
import { LogView } from "./views/LogView";
import { MatchView } from "./views/MatchView";
import { PrepView } from "./views/PrepView";
import { SettingsView } from "./views/SettingsView";
import { SpeakerView } from "./views/SpeakerView";

function AppShell() {
  const { shellStyle, phoneStyle, loadError, writeError, clockRecoveryWarning, theme } = useMatchUi();
  return (
    <div style={shellStyle}>
      <ClockBar />
      <div className="app-frame" style={phoneStyle}>
        <PwaUpdateBar />
        {clockRecoveryWarning && (
          <div
            role="alert"
            style={{
              padding: 12,
              borderRadius: theme.radius.lg,
              border: "1px solid " + theme.text.warning,
              background: theme.fill.warningSubtle,
              color: theme.text.warning,
              fontSize: 14,
              fontWeight: 600,
            }}
          >
            {clockRecoveryWarning}
          </div>
        )}
        {writeError && (
          <div
            role="alert"
            style={{
              padding: 12,
              borderRadius: theme.radius.lg,
              border: "1px solid " + theme.text.danger,
              background: theme.fill.dangerSubtle,
              color: theme.text.danger,
              fontSize: 14,
              fontWeight: 600,
            }}
          >
            {writeError}
          </div>
        )}
        {loadError && (
          <div
            role="alert"
            style={{
              padding: 12,
              borderRadius: theme.radius.lg,
              border: "1px solid " + theme.text.danger,
              background: theme.fill.dangerSubtle,
              color: theme.text.danger,
              fontSize: 14,
              fontWeight: 600,
            }}
          >
            {loadError}
          </div>
        )}
        <DemoHeader />
        <PilotBanner />
        <IntroView />
        <TabNav />
        <PrepView />
        <EndView />
        <MatchView />
        <BoxView />
        <LineupView />
        <LogView />
        <SettingsView />
        <SpeakerView />
        <ClockSourceCard />
        <ClockModeCard />
        <SyncBar />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <MatchUiProvider>
      <AppShell />
    </MatchUiProvider>
  );
}
