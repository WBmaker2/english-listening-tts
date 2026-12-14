import { Link } from 'react-router-dom';
import { useAppStore } from '../state/AppStore';
import { Icon } from './icons';

export function AppHeader() {
  const { setUpdatesOpen, setSettingsOpen, setHelpOpen } = useAppStore();
  return (
    <header className="app-header">
      <Link to="/" className="brand" aria-label="자료 목록으로 이동">
        <span className="brand-mark" aria-hidden="true">
          <Icon name="volume" size={22} />
        </span>
        <span className="brand-text">
          <strong>영어 듣기 플레이어</strong>
          <small>CLASSROOM LISTENING</small>
        </span>
      </Link>
      <div className="header-actions">
        <button
          type="button"
          className="header-button"
          onClick={() => setUpdatesOpen(true)}
          aria-label="업데이트 내역"
        >
          <Icon name="history" size={18} />
          <span>업데이트 내역</span>
        </button>
        <button
          type="button"
          className="icon-button bordered"
          onClick={() => setHelpOpen(true)}
          aria-label="도움말"
          title="도움말 (? 키)"
        >
          <Icon name="info" />
        </button>
        <button
          type="button"
          className="icon-button bordered"
          onClick={() => setSettingsOpen(true)}
          aria-label="설정"
        >
          <Icon name="settings" />
        </button>
      </div>
    </header>
  );
}
