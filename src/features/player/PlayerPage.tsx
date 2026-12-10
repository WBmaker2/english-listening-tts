import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAppStore } from '../../state/AppStore';
import type { TtsVoice } from '../../tts';
import { PlaybackController, type PlaybackSnapshot } from '../../player/PlaybackController';
import { buildQueue, buildSingleItem } from '../../player/queue';
import { resolveVoiceId } from '../../lib/voice';
import { isButtonTarget, isEditableTarget, lessonDisplayTitle } from '../../lib/utils';
import { Icon } from '../../components/icons';

type WakeLockLike = {
  release: () => Promise<void>;
};

type NavigatorWithWakeLock = Navigator & {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockLike>;
  };
};

function statusLabel(status: PlaybackSnapshot['status'], gapSeconds: number): string {
  switch (status) {
    case 'playing':
      return '재생 중';
    case 'paused':
      return '일시정지';
    case 'gap':
      return `다음 문장까지 ${gapSeconds}초`;
    case 'finished':
      return '재생 완료';
    default:
      return '준비';
  }
}

export function PlayerPage() {
  const { id } = useParams<{ id: string }>();
  const {
    lessons,
    preferences,
    apiKey,
    engine,
    updateLesson,
    setSettingsOpen,
    showToast,
  } = useAppStore();
  const lesson = lessons.find((item) => item.id === id);

  const [controller] = useState(() => new PlaybackController(engine));
  const [snapshot, setSnapshot] = useState<PlaybackSnapshot>(() =>
    controller.getSnapshot(),
  );
  const [voices, setVoices] = useState<TtsVoice[]>([]);
  const [cursor, setCursor] = useState(0);
  const [hideText, setHideText] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const wakeLockRef = useRef<WakeLockLike | null>(null);

  useEffect(() => controller.subscribe(setSnapshot), [controller]);

  useEffect(() => {
    return () => {
      controller.stop();
    };
  }, [controller]);

  useEffect(() => {
    let active = true;
    engine
      .listVoices()
      .then((list) => {
        if (active) setVoices(list);
      })
      .catch(() => {
        if (active) setVoices([]);
      });
    return () => {
      active = false;
    };
  }, [engine, apiKey]);

  const playable = useMemo(() => {
    if (!lesson) return [];
    return lesson.sentences
      .map((sentence, index) => ({ sentence, index }))
      .filter(({ sentence }) => sentence.text.trim().length > 0);
  }, [lesson]);

  useEffect(() => {
    setCursor((current) => Math.min(current, Math.max(0, playable.length - 1)));
  }, [playable.length]);

  const savedVoiceId = lesson?.settings.voiceId ?? null;
  const voiceId = resolveVoiceId(voices, savedVoiceId, preferences.engineMode);

  useEffect(() => {
    if (!lesson) return;
    controller.setOptions({
      voiceId,
      rate: lesson.settings.rate,
      volume: 1,
      gapSeconds: lesson.settings.gapSeconds,
    });
  }, [
    controller,
    voiceId,
    lesson?.settings.rate,
    lesson?.settings.gapSeconds,
    lesson,
  ]);

  const currentSourceIndex = snapshot.currentItem?.sourceIndex;
  const currentInPlayable =
    currentSourceIndex === undefined
      ? -1
      : playable.findIndex((entry) => entry.index === currentSourceIndex);

  useEffect(() => {
    if (snapshot.status === 'finished' && currentInPlayable >= 0) {
      setCursor(currentInPlayable);
    }
  }, [snapshot.status, currentInPlayable]);

  const showCurrentItem =
    snapshot.status === 'playing' ||
    snapshot.status === 'paused' ||
    snapshot.status === 'gap';
  const displayCursor =
    showCurrentItem && currentInPlayable >= 0
      ? currentInPlayable
      : Math.min(cursor, Math.max(0, playable.length - 1));
  const displayEntry = playable[displayCursor];
  const displaySentence = displayEntry?.sentence;
  const displayNumber = playable.length > 0 ? displayCursor + 1 : 0;
  const total = playable.length;
  const gapSeconds = Math.max(0, Math.ceil(snapshot.gapRemainingMs / 1000));
  const isPlaying = snapshot.status === 'playing' || snapshot.status === 'gap';
  const isActive = isPlaying || snapshot.status === 'paused';
  const progressPercent =
    snapshot.items.length > 0
      ? ((snapshot.currentIndex + 1) / snapshot.items.length) * 100
      : total > 0
        ? (displayNumber / total) * 100
        : 0;

  useEffect(() => {
    if (!lesson) return;
    document.title = `${lessonDisplayTitle(lesson)} · 수업 모드`;
    return () => {
      document.title = '영어 듣기 플레이어';
    };
  }, [lesson]);

  useEffect(() => {
    const handleFullscreen = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFullscreen);
    return () => document.removeEventListener('fullscreenchange', handleFullscreen);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const updateWakeLock = async () => {
      if (isPlaying) {
        const wakeLock = (navigator as NavigatorWithWakeLock).wakeLock;
        if (!wakeLockRef.current && wakeLock) {
          try {
            const lock = await wakeLock.request('screen');
            if (cancelled) {
              await lock.release();
            } else {
              wakeLockRef.current = lock;
            }
          } catch {
            // 지원하지 않거나 거부된 경우 그냥 넘어간다.
          }
        }
      } else if (wakeLockRef.current) {
        const lock = wakeLockRef.current;
        wakeLockRef.current = null;
        try {
          await lock.release();
        } catch {
          // ignore
        }
      }
    };
    void updateWakeLock();
    return () => {
      cancelled = true;
    };
  }, [isPlaying]);

  useEffect(() => {
    return () => {
      void wakeLockRef.current?.release();
      wakeLockRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (snapshot.error) showToast(snapshot.error, 'error');
  }, [snapshot.error, showToast]);

  if (!lesson) {
    return (
      <div className="player-shell player-missing">
        <div className="empty-state">
          <h1>문장 세트를 찾을 수 없습니다</h1>
          <p>삭제되었거나 주소가 잘못되었습니다.</p>
          <Link to="/" className="btn btn-primary">
            자료 목록으로
          </Link>
        </div>
      </div>
    );
  }

  const startAll = () => {
    const items = buildQueue(lesson.sentences, lesson.settings);
    if (items.length === 0) {
      showToast('재생할 문장이 없습니다. 문장을 먼저 입력해 주세요.', 'error');
      return;
    }
    setCursor(0);
    setRevealed(false);
    controller.start(items, 0);
  };

  const playSingle = (playableIndex: number) => {
    const entry = playable[playableIndex];
    if (!entry) return;
    setCursor(playableIndex);
    controller.startSingle(buildSingleItem(entry.sentence, entry.index));
  };

  const togglePlay = () => {
    if (snapshot.status === 'playing' || snapshot.status === 'gap') {
      controller.pause();
      return;
    }
    if (snapshot.status === 'paused') {
      controller.resume();
      return;
    }
    if (snapshot.status === 'finished') {
      startAll();
      return;
    }
    playSingle(displayCursor);
  };

  const toggleAll = () => {
    if (isActive) {
      controller.stop();
      return;
    }
    startAll();
  };

  const goNext = () => {
    if (snapshot.items.length > 0 && snapshot.status !== 'idle' && snapshot.status !== 'finished') {
      controller.next();
      return;
    }
    setCursor((current) => Math.min(Math.max(0, playable.length - 1), current + 1));
  };

  const goPrevious = () => {
    if (snapshot.items.length > 0 && snapshot.status !== 'idle' && snapshot.status !== 'finished') {
      controller.previous();
      return;
    }
    setCursor((current) => Math.max(0, current - 1));
  };

  const replay = () => {
    if (snapshot.items.length > 0 && snapshot.status !== 'idle') {
      controller.replay();
      return;
    }
    playSingle(displayCursor);
  };

  const toggleHide = () => {
    setHideText((previous) => {
      if (!previous) setRevealed(false);
      return !previous;
    });
  };

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      showToast('전체 화면을 시작할 수 없습니다. 브라우저 설정을 확인해 주세요.', 'error');
    }
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isEditableTarget(event.target)) return;
      if (
        (event.key === ' ' || event.key === 'Enter') &&
        isButtonTarget(event.target)
      ) {
        return;
      }
      switch (event.key) {
        case ' ':
          event.preventDefault();
          togglePlay();
          break;
        case 'ArrowRight':
          event.preventDefault();
          goNext();
          break;
        case 'ArrowLeft':
          event.preventDefault();
          goPrevious();
          break;
        case 'r':
        case 'R':
          event.preventDefault();
          replay();
          break;
        case 'a':
        case 'A':
          event.preventDefault();
          toggleAll();
          break;
        case 'h':
        case 'H':
          event.preventDefault();
          toggleHide();
          break;
        case 'f':
        case 'F':
          event.preventDefault();
          void toggleFullscreen();
          break;
        case 'Escape':
          if (document.fullscreenElement) {
            event.preventDefault();
            void document.exitFullscreen();
          }
          break;
        default:
          break;
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  });

  const updateSettings = (patch: Partial<typeof lesson.settings>) => {
    updateLesson(lesson.id, (current) => ({
      ...current,
      settings: { ...current.settings, ...patch },
    }));
  };

  const savedVoiceMissing =
    Boolean(savedVoiceId) && !voices.some((voice) => voice.id === savedVoiceId);

  return (
    <div className="player-shell">
      <header className="player-top">
        <Link to="/" className="player-back" aria-label="자료 목록으로 돌아가기">
          <Icon name="back" size={20} />
          <span>자료 목록</span>
        </Link>
        <div className="player-title">
          <p className="eyebrow">Classroom player</p>
          <h1>{lessonDisplayTitle(lesson)}</h1>
        </div>
        <div className="player-top-actions">
          <span className="player-count">
            <strong>{displayNumber}</strong>
            <span>/ {total || '—'}</span>
          </span>
          <button
            type="button"
            className="icon-button player-icon"
            onClick={() => setSettingsOpen(true)}
            aria-label="설정"
          >
            <Icon name="settings" />
          </button>
          <button
            type="button"
            className="icon-button player-icon"
            onClick={() => void toggleFullscreen()}
            aria-label={isFullscreen ? '전체 화면 종료' : '전체 화면'}
          >
            <Icon name="fullscreen" />
          </button>
        </div>
      </header>

      <main className="player-stage">
        <div className="player-glow player-glow-one" aria-hidden="true" />
        <div className="player-glow player-glow-two" aria-hidden="true" />

        <div className="player-status-row">
          <span className={`status-pill status-${snapshot.status}`}>
            <span className="status-pulse" aria-hidden="true" />
            {statusLabel(snapshot.status, gapSeconds)}
          </span>
          {hideText ? <span className="status-pill mode-pill">문제 모드</span> : null}
          {lesson.settings.repeatCount > 1 ? (
            <span className="status-pill soft">
              <Icon name="repeat" size={14} />
              {lesson.settings.repeatCount}회 반복
            </span>
          ) : null}
        </div>

        <div className="player-content" aria-live="polite">
          {hideText && !revealed ? (
            <div className="problem-card">
              <p className="eyebrow">Listening test</p>
              <div className="problem-number">
                {displayNumber || 1}
                <span>번 문제</span>
              </div>
              <p className="problem-hint">문장은 화면에 보이지 않습니다.</p>
            </div>
          ) : (
            <div className="sentence-card">
              <p className="eyebrow">Listen carefully</p>
              <p className="player-sentence">
                {displaySentence?.text || '문장을 먼저 입력해 주세요.'}
              </p>
              {revealed ? <span className="answer-badge">정답 보기</span> : null}
            </div>
          )}
        </div>

        {snapshot.status === 'gap' ? (
          <div className="gap-counter" aria-live="polite">
            <span>다음 문장까지</span>
            <strong>{gapSeconds}</strong>
            <span>초</span>
          </div>
        ) : null}

        {snapshot.error ? (
          <p className="player-error" role="alert">
            <Icon name="alert" size={17} />
            {snapshot.error}
          </p>
        ) : null}

        <div className="player-controls">
          <button
            type="button"
            className="round-button"
            onClick={goPrevious}
            aria-label="이전 문장"
            disabled={displayCursor === 0 && !isActive}
          >
            <Icon name="prev" size={24} />
          </button>
          <button
            type="button"
            className={`play-button ${isPlaying ? 'is-playing' : ''} ${
              snapshot.status === 'idle' ? 'btn-pulse' : ''
            }`}
            onClick={togglePlay}
            aria-label={
              isPlaying ? '일시정지' : snapshot.status === 'paused' ? '계속 재생' : '재생'
            }
          >
            <Icon
              name={isPlaying ? 'pause' : 'play'}
              size={34}
              className="play-button-icon"
            />
            <span>{isPlaying ? '일시정지' : snapshot.status === 'paused' ? '계속' : '재생'}</span>
          </button>
          <button
            type="button"
            className="round-button"
            onClick={goNext}
            aria-label="다음 문장"
            disabled={displayCursor >= total - 1 && !isActive}
          >
            <Icon name="next" size={24} />
          </button>
        </div>

        <div className="player-secondary">
          <button type="button" className="ghost-pill" onClick={replay}>
            <Icon name="repeat" size={17} />
            현재 문장 다시
          </button>
          <button type="button" className="ghost-pill" onClick={toggleAll}>
            <Icon name={isActive ? 'stop' : 'play'} size={17} />
            {isActive ? '전체 정지' : '전체 재생'}
          </button>
          <button type="button" className="ghost-pill" onClick={toggleHide}>
            <Icon name={hideText ? 'eye' : 'eyeOff'} size={17} />
            {hideText ? '가리기 해제' : '텍스트 가리기'}
          </button>
          {hideText ? (
            <button
              type="button"
              className="ghost-pill"
              onClick={() => setRevealed((previous) => !previous)}
            >
              <Icon name={revealed ? 'eyeOff' : 'eye'} size={17} />
              {revealed ? '다시 가리기' : '정답 보기'}
            </button>
          ) : null}
        </div>
      </main>

      <footer className="player-dock">
        <div
          className="progress-track"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progressPercent)}
          aria-label="재생 진행"
        >
          <span style={{ width: `${Math.min(100, Math.max(0, progressPercent))}%` }} />
        </div>
        <div className="player-dock-row">
          <label className="dock-field voice-dock">
            <span>목소리</span>
            <select
              value={voiceId}
              onChange={(event) => updateSettings({ voiceId: event.target.value })}
            >
              {savedVoiceMissing ? (
                <option value={savedVoiceId ?? ''}>
                  {savedVoiceId?.startsWith('gemini:')
                    ? `Gemini ${savedVoiceId.slice(7)} (키 필요)`
                    : '저장된 음성'}
                </option>
              ) : null}
              <optgroup label="브라우저 음성">
                {voices
                  .filter((voice) => voice.engine === 'browser')
                  .map((voice) => (
                    <option key={voice.id} value={voice.id}>
                      {voice.name} · {voice.lang}
                    </option>
                  ))}
              </optgroup>
              {voices.some((voice) => voice.engine === 'gemini') ? (
                <optgroup label="Gemini 음성">
                  {voices
                    .filter((voice) => voice.engine === 'gemini')
                    .map((voice) => (
                      <option key={voice.id} value={voice.id}>
                        {voice.name} · {voice.description ?? 'Gemini'}
                      </option>
                    ))}
                </optgroup>
              ) : null}
            </select>
          </label>
          <label className="dock-field">
            <span>속도</span>
            <select
              value={lesson.settings.rate}
              onChange={(event) =>
                updateSettings({ rate: Number(event.target.value) })
              }
            >
              {[0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2].map((value) => (
                <option key={value} value={value}>
                  {value.toFixed(1)}×
                </option>
              ))}
            </select>
          </label>
          <label className="dock-field">
            <span>간격</span>
            <select
              value={lesson.settings.gapSeconds}
              onChange={(event) =>
                updateSettings({ gapSeconds: Number(event.target.value) })
              }
            >
              {[1, 2, 3, 4, 5, 6, 8, 10].map((value) => (
                <option key={value} value={value}>
                  {value}초
                </option>
              ))}
            </select>
          </label>
          <label className="dock-field">
            <span>반복</span>
            <select
              value={lesson.settings.repeatCount}
              onChange={(event) =>
                updateSettings({ repeatCount: Number(event.target.value) })
              }
            >
              {[1, 2, 3].map((value) => (
                <option key={value} value={value}>
                  {value}회
                </option>
              ))}
            </select>
          </label>
          <label className="dock-check">
            <input
              type="checkbox"
              checked={lesson.settings.shuffle}
              onChange={(event) =>
                updateSettings({ shuffle: event.target.checked })
              }
            />
            <Icon name="shuffle" size={15} />
            순서 섞기
          </label>
        </div>
        <div className="shortcut-hints">
          <span>
            <kbd>Space</kbd> 재생/일시정지
          </span>
          <span>
            <kbd>←</kbd>
            <kbd>→</kbd> 이동
          </span>
          <span>
            <kbd>R</kbd> 다시
          </span>
          <span>
            <kbd>H</kbd> 가리기
          </span>
          <span>
            <kbd>F</kbd> 전체화면
          </span>
        </div>
      </footer>
    </div>
  );
}
