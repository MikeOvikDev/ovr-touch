import { ClockBar } from "./components/ClockBar";
import { DemoHeader } from "./components/DemoHeader";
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
  const { shellStyle, phoneStyle } = useMatchUi();
  return (
    <div style={shellStyle}>
      <ClockBar />
      <div style={phoneStyle}>
        <DemoHeader />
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
