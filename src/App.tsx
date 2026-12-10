import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppStoreProvider, useAppStore } from './state/AppStore';
import { Toast } from './components/Toast';
import { LessonListPage } from './features/lessons/LessonListPage';
import { LessonEditorPage } from './features/lessons/LessonEditorPage';
import { PlayerPage } from './features/player/PlayerPage';
import { SettingsModal } from './features/settings/SettingsModal';
import { UpdateHistoryModal } from './features/updates/UpdateHistoryModal';

function AppChrome() {
  const { settingsOpen, updatesOpen, toast } = useAppStore();
  return (
    <>
      <a className="skip-link" href="#main-content">
        본문으로 건너뛰기
      </a>
      <Routes>
        <Route path="/" element={<LessonListPage />} />
        <Route path="/lesson/:id/edit" element={<LessonEditorPage />} />
        <Route path="/lesson/:id/play" element={<PlayerPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {settingsOpen ? <SettingsModal /> : null}
      {updatesOpen ? <UpdateHistoryModal /> : null}
      <Toast toast={toast} />
    </>
  );
}

export function App() {
  return (
    <AppStoreProvider>
      <HashRouter>
        <AppChrome />
      </HashRouter>
    </AppStoreProvider>
  );
}
