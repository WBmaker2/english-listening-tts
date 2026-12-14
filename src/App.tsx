import { useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppStoreProvider, useAppStore } from './state/AppStore';
import { Toast } from './components/Toast';
import { isEditableTarget } from './lib/utils';
import { LessonListPage } from './features/lessons/LessonListPage';
import { LessonEditorPage } from './features/lessons/LessonEditorPage';
import { PlayerPage } from './features/player/PlayerPage';
import { SettingsModal } from './features/settings/SettingsModal';
import { UpdateHistoryModal } from './features/updates/UpdateHistoryModal';
import { HelpModal } from './features/help/HelpModal';

function AppChrome() {
  const {
    settingsOpen,
    updatesOpen,
    helpOpen,
    toast,
    setHelpOpen,
    undoLastDelete,
  } = useAppStore();

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isEditableTarget(event.target)) return;

      const isUndo =
        (event.metaKey || event.ctrlKey) &&
        !event.shiftKey &&
        event.key.toLowerCase() === 'z';
      if (isUndo) {
        if (settingsOpen || updatesOpen || helpOpen) return;
        event.preventDefault();
        undoLastDelete();
        return;
      }

      if (
        event.key === '?' &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey
      ) {
        if (settingsOpen || updatesOpen) return;
        event.preventDefault();
        setHelpOpen(!helpOpen);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [
    helpOpen,
    setHelpOpen,
    settingsOpen,
    undoLastDelete,
    updatesOpen,
  ]);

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
      {helpOpen ? <HelpModal onClose={() => setHelpOpen(false)} /> : null}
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
