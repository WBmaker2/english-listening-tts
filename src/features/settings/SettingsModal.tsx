import { useEffect, useRef, useState } from 'react';
import { GEMINI_MODELS, type EngineMode, type Theme } from '../../types';
import { useAppStore } from '../../state/AppStore';
import { testGeminiConnection, GeminiTtsError } from '../../tts';
import { clearAudioCache, getAudioCacheSize } from '../../tts/audioCache';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Icon } from '../../components/icons';
import { Modal } from '../../components/Modal';

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 MB';
  if (bytes < 1024 * 1024) return `${Math.ceil(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function SettingsModal() {
  const {
    apiKey,
    preferences,
    updatePreferences,
    saveGeminiKey,
    deleteGeminiKey,
    deleteAllLessons,
    exportLessons,
    setSettingsOpen,
    showToast,
  } = useAppStore();

  const [keyInput, setKeyInput] = useState(apiKey ?? '');
  const [showKey, setShowKey] = useState(false);
  const [remember, setRemember] = useState(preferences.geminiRemember);
  const [model, setModel] = useState(preferences.geminiModel);
  const [engineMode, setEngineMode] = useState<EngineMode>(preferences.engineMode);
  const [theme, setTheme] = useState<Theme>(preferences.theme);
  const [rate, setRate] = useState(preferences.defaults.rate);
  const [gap, setGap] = useState(preferences.defaults.gapSeconds);
  const [repeat, setRepeat] = useState(preferences.defaults.repeatCount);
  const [testState, setTestState] = useState<'idle' | 'testing' | 'success' | 'error'>(
    'idle',
  );
  const [testMessage, setTestMessage] = useState('');
  const [cacheBytes, setCacheBytes] = useState<number | null>(null);
  const [deleteKeyArmed, setDeleteKeyArmed] = useState(false);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const testAbort = useRef<AbortController | null>(null);

  useEffect(() => {
    let mounted = true;
    getAudioCacheSize().then((size) => {
      if (mounted) setCacheBytes(size);
    });
    return () => {
      mounted = false;
      testAbort.current?.abort();
    };
  }, []);

  const handleTest = async () => {
    const key = keyInput.trim();
    if (!key) {
      setTestState('error');
      setTestMessage('먼저 Gemini API 키를 입력해 주세요.');
      return;
    }
    testAbort.current?.abort();
    const controller = new AbortController();
    testAbort.current = controller;
    setTestState('testing');
    setTestMessage('Gemini 목소리로 짧은 문장을 만들고 있습니다…');
    try {
      await testGeminiConnection(key, model, controller.signal);
      setTestState('success');
      setTestMessage('연결 성공! Gemini 음성이 재생되었습니다.');
    } catch (error) {
      if (controller.signal.aborted) return;
      setTestState('error');
      setTestMessage(
        error instanceof GeminiTtsError
          ? error.userMessage
          : '연결에 실패했습니다. 키와 인터넷 연결을 확인해 주세요.',
      );
    }
  };

  const handleSave = () => {
    const trimmed = keyInput.trim();
    if (trimmed !== (apiKey ?? '')) {
      saveGeminiKey(trimmed, remember);
    } else if (remember !== preferences.geminiRemember) {
      saveGeminiKey(apiKey ?? '', remember);
    }
    updatePreferences({
      engineMode,
      geminiModel: model,
      geminiRemember: remember,
      theme,
      defaults: {
        rate,
        gapSeconds: gap,
        repeatCount: repeat,
      },
    });
    showToast('설정을 저장했습니다.', 'success');
    setSettingsOpen(false);
  };

  const handleDeleteKey = () => {
    if (!deleteKeyArmed) {
      setDeleteKeyArmed(true);
      return;
    }
    deleteGeminiKey();
    setKeyInput('');
    setDeleteKeyArmed(false);
    setTestState('idle');
    setTestMessage('');
  };

  const handleClearCache = async () => {
    await clearAudioCache();
    setCacheBytes(0);
    showToast('오디오 캐시를 비웠습니다.', 'success');
  };

  return (
    <>
      <Modal
        title="설정"
        eyebrow="Voice & classroom"
        size="lg"
        onClose={() => setSettingsOpen(false)}
        footer={
          <>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setSettingsOpen(false)}
            >
              닫기
            </button>
            <button type="button" className="btn btn-primary" onClick={handleSave}>
              <Icon name="check" size={18} />
              설정 저장
            </button>
          </>
        }
      >
        <div className="settings-stack">
          <section className="settings-section">
            <div className="settings-heading">
              <div>
                <h3>기본 음성 방식</h3>
                <p>새로 만드는 세트의 기본값입니다. 세트마다 바꿀 수 있습니다.</p>
              </div>
            </div>
            <div className="segmented" role="group" aria-label="기본 음성 방식">
              {(
                [
                  ['browser', '브라우저 음성', '무료 · 설치 불필요'],
                  ['gemini', 'Gemini 음성', 'API 키 필요'],
                  ['auto', '자동', 'Gemini 우선, 실패 시 기본'],
                ] as const
              ).map(([value, label, hint]) => (
                <button
                  key={value}
                  type="button"
                  className={`segment ${engineMode === value ? 'is-active' : ''}`}
                  onClick={() => setEngineMode(value)}
                >
                  <strong>{label}</strong>
                  <span>{hint}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="settings-section">
            <div className="settings-heading">
              <div>
                <h3>Gemini API 키</h3>
                <p>
                  키는 이 브라우저에만 저장되고 앱 서버로 전송되지 않습니다.
                  무료 티어는 사용 한도가 있습니다.
                </p>
              </div>
              <span className={`status-dot ${apiKey ? 'is-on' : ''}`}>
                {apiKey ? '키 저장됨' : '키 없음'}
              </span>
            </div>

            <label className="field">
              <span className="field-label">API 키</span>
              <div className="key-input-row">
                <input
                  className="input mono"
                  type={showKey ? 'text' : 'password'}
                  value={keyInput}
                  onChange={(event) => {
                    setKeyInput(event.target.value);
                    setTestState('idle');
                  }}
                  placeholder="Gemini API 키를 붙여 넣으세요"
                  autoComplete="off"
                  spellCheck={false}
                />
                <button
                  type="button"
                  className="icon-button bordered"
                  onClick={() => setShowKey((prev) => !prev)}
                  aria-label={showKey ? '키 가리기' : '키 보기'}
                >
                  <Icon name={showKey ? 'eyeOff' : 'eye'} />
                </button>
              </div>
            </label>

            <div className="checkbox-row">
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(event) => setRemember(event.target.checked)}
                />
                <span>이 브라우저에 기억 (교실 전용 PC에서만)</span>
              </label>
            </div>

            <label className="field">
              <span className="field-label">모델</span>
              <select
                className="input"
                value={model}
                onChange={(event) => {
                  setModel(event.target.value as typeof model);
                  setTestState('idle');
                }}
              >
                {GEMINI_MODELS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label} — {item.hint}
                  </option>
                ))}
              </select>
            </label>

            <div className="button-row">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleTest}
                disabled={testState === 'testing'}
              >
                <Icon name="sparkles" size={18} />
                {testState === 'testing' ? '테스트 중…' : '연결 테스트'}
              </button>
              <a
                className="btn btn-ghost"
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noreferrer"
              >
                <Icon name="key" size={18} />
                키 발급 페이지
                <Icon name="external" size={15} />
              </a>
              <a
                className="btn btn-ghost"
                href="https://aistudio.google.com/rate-limit"
                target="_blank"
                rel="noreferrer"
              >
                무료 사용량 확인
                <Icon name="external" size={15} />
              </a>
              {apiKey ? (
                <button
                  type="button"
                  className={`btn ${deleteKeyArmed ? 'btn-danger' : 'btn-ghost'}`}
                  onClick={handleDeleteKey}
                >
                  <Icon name="trash" size={17} />
                  {deleteKeyArmed ? '한 번 더 눌러 삭제' : '키 삭제'}
                </button>
              ) : null}
            </div>

            {testMessage ? (
              <p
                className={`inline-message inline-message-${testState === 'error' ? 'error' : testState === 'success' ? 'success' : 'info'}`}
                role="status"
              >
                {testMessage}
              </p>
            ) : null}
          </section>

          <section className="settings-section settings-grid">
            <div>
              <div className="settings-heading">
                <div>
                  <h3>기본 재생값</h3>
                  <p>새 세트를 만들 때 사용합니다.</p>
                </div>
              </div>
              <div className="three-col">
                <label className="field">
                  <span className="field-label">속도</span>
                  <select
                    className="input"
                    value={rate}
                    onChange={(event) => setRate(Number(event.target.value))}
                  >
                    {[0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2].map((value) => (
                      <option key={value} value={value}>
                        {value.toFixed(1)}×
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span className="field-label">간격</span>
                  <select
                    className="input"
                    value={gap}
                    onChange={(event) => setGap(Number(event.target.value))}
                  >
                    {[1, 2, 3, 4, 5, 6, 8, 10].map((value) => (
                      <option key={value} value={value}>
                        {value}초
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span className="field-label">반복</span>
                  <select
                    className="input"
                    value={repeat}
                    onChange={(event) => setRepeat(Number(event.target.value))}
                  >
                    {[1, 2, 3].map((value) => (
                      <option key={value} value={value}>
                        {value}회
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
            <div>
              <div className="settings-heading">
                <div>
                  <h3>화면 테마</h3>
                  <p>수업 모드는 항상 어두운 화면을 사용합니다.</p>
                </div>
              </div>
              <div className="segmented compact" role="group" aria-label="화면 테마">
                {(
                  [
                    ['system', '시스템'],
                    ['light', '라이트'],
                    ['dark', '다크'],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={`segment ${theme === value ? 'is-active' : ''}`}
                    onClick={() => setTheme(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="settings-section">
            <div className="settings-heading">
              <div>
                <h3>오디오 캐시</h3>
                <p>Gemini가 만든 음성을 브라우저에 저장해 다시 쓸 때 비용을 줄입니다.</p>
              </div>
              <strong className="cache-size">
                {cacheBytes === null ? '계산 중…' : formatBytes(cacheBytes)}
              </strong>
            </div>
            <button type="button" className="btn btn-ghost" onClick={handleClearCache}>
              <Icon name="trash" size={17} />
              캐시 비우기
            </button>
          </section>

          <section className="settings-section">
            <div className="settings-heading">
              <div>
                <h3>자료 관리</h3>
                <p>문장 세트는 이 브라우저에 저장됩니다. 정기적으로 JSON 백업을 권장합니다.</p>
              </div>
            </div>
            <div className="button-row">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => exportLessons()}
              >
                <Icon name="download" size={18} />
                전체 JSON 내보내기
              </button>
              <button
                type="button"
                className="btn btn-danger-ghost"
                onClick={() => setConfirmDeleteAll(true)}
              >
                <Icon name="trash" size={17} />
                모든 자료 삭제
              </button>
            </div>
          </section>

          <p className="settings-footnote">
            <Icon name="info" size={16} />
            Gemini 무료 티어의 한도와 데이터 사용 정책은 Google AI Studio에서 확인하세요.
            민감한 문장은 브라우저 음성으로 재생하는 것을 권장합니다.
          </p>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmDeleteAll}
        title="모든 자료를 삭제할까요?"
        message={
          <>
            이 브라우저에 저장된 모든 문장 세트가 사라집니다. 삭제 후 화면 아래{' '}
            <strong>실행 취소</strong>로 되돌릴 수 있지만, 먼저 JSON으로 내보내 두는 것을
            권장합니다.
          </>
        }
        confirmLabel="모두 삭제"
        danger
        onCancel={() => setConfirmDeleteAll(false)}
        onConfirm={() => {
          deleteAllLessons();
          setConfirmDeleteAll(false);
        }}
      />
    </>
  );
}
