import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAppStore } from '../../state/AppStore';
import type { TtsVoice } from '../../tts';
import { PlaybackController, type PlaybackSnapshot } from '../../player/PlaybackController';
import {
  buildQueue,
  buildSingleItem,
  buildSpeakerAssignments,
  withGapOverride,
  type QueueItem,
} from '../../player/queue';
import {
  browserFallbackForGender,
  resolveDialogueVoicePair,
  resolveVoiceId,
  voiceDisplayName,
} from '../../lib/voice';
import {
  isButtonTarget,
  isEditableTarget,
  lessonDisplayTitle,
} from '../../lib/utils';
import { printAnswerSheet } from '../../lib/print';
import { Icon } from '../../components/icons';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { VoiceSelect } from '../../components/VoiceSelect';
import { AudioPrepDialog } from './AudioPrepDialog';
import { DialogueVoicesDialog } from './DialogueVoicesDialog';
import { LessonSwitchDialog } from './LessonSwitchDialog';
import type { PlayerTextScale } from '../../types';

type WakeLockLike = {
  release: () => Promise<void>;
};

type NavigatorWithWakeLock = Navigator & {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockLike>;
  };
};

function statusLabel(
  status: PlaybackSnapshot['status'],
  gapSeconds: number,
  gapPrefix: string,
): string {
  switch (status) {
    case 'playing':
      return '재생 중';
    case 'paused':
      return '일시정지';
    case 'gap':
      return `${gapPrefix} ${gapSeconds}초`;
    case 'finished':
      return '재생 완료';
    default:
      return '준비';
  }
}

const TEXT_SCALE_OPTIONS: { value: PlayerTextScale; label: string }[] = [
  { value: 'normal', label: '보통' },
  { value: 'large', label: '크게' },
  { value: 'xlarge', label: '아주 크게' },
];

export function PlayerPage() {
  const { id } = useParams<{ id: string }>();
  const {
    lessons,
    preferences,
    apiKey,
    engine,
    updateLesson,
    updatePreferences,
    setSettingsOpen,
    setHelpOpen,
    showToast,
  } = useAppStore();
  const lesson = lessons.find((item) => item.id === id);
  const playerTextScale = preferences.playerTextScale;

  const [controller] = useState(() => new PlaybackController(engine));
  const [snapshot, setSnapshot] = useState<PlaybackSnapshot>(() =>
    controller.getSnapshot(),
  );
  const [voices, setVoices] = useState<TtsVoice[]>([]);
  const [cursor, setCursor] = useState(0);
  const [hideText, setHideText] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [locked, setLocked] = useState(false);
  const [unlockOpen, setUnlockOpen] = useState(false);
  const [revealOpen, setRevealOpen] = useState(false);
  const [prepOpen, setPrepOpen] = useState(false);
  const [switchOpen, setSwitchOpen] = useState(false);
  const [dialogueVoicesOpen, setDialogueVoicesOpen] = useState(false);
  const [resumePoint, setResumePoint] = useState<{
    items: QueueItem[];
    index: number;
  } | null>(null);
  const wakeLockRef = useRef<WakeLockLike | null>(null);

  useEffect(() => controller.subscribe(setSnapshot), [controller]);

  useEffect(() => {
    return () => {
      controller.stop();
    };
  }, [controller]);

  useEffect(() => {
    if (!lesson?.id) return;
    controller.stop();
    setCursor(0);
    setHideText(false);
    setRevealed(false);
    setLocked(false);
    setResumePoint(null);
    setPrepOpen(false);
    setDialogueVoicesOpen(false);
  }, [controller, lesson?.id]);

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
  const dialogueMode = lesson?.settings.dialogueMode ?? false;
  const dialoguePair = useMemo(
    () =>
      resolveDialogueVoicePair(
        voices,
        lesson?.settings,
        preferences.engineMode,
      ),
    [
      lesson?.settings.dialogueFemaleVoiceId,
      lesson?.settings.dialogueMaleVoiceId,
      preferences.engineMode,
      voices,
    ],
  );
  const maleDialogueVoiceId = dialogueMode
    ? dialoguePair.male ?? voiceId
    : null;
  const femaleDialogueVoiceId = dialogueMode
    ? dialoguePair.female ?? voiceId
    : null;
  const voiceBySpeaker = useMemo(
    () =>
      dialogueMode
        ? {
            male: maleDialogueVoiceId ?? voiceId,
            female: femaleDialogueVoiceId ?? voiceId,
          }
        : undefined,
    [dialogueMode, femaleDialogueVoiceId, maleDialogueVoiceId, voiceId],
  );
  const fallbackBySpeaker = useMemo(
    () =>
      dialogueMode
        ? {
            male: browserFallbackForGender(voices, 'male') ?? 'browser:default',
            female:
              browserFallbackForGender(voices, 'female') ?? 'browser:default',
          }
        : undefined,
    [dialogueMode, voices],
  );
  const speakerAssignments = useMemo(
    () =>
      lesson
        ? buildSpeakerAssignments(lesson.sentences, lesson.settings)
        : new Map(),
    [lesson],
  );

  useEffect(() => {
    if (!lesson) return;
    controller.setOptions({
      voiceId,
      voiceBySpeaker,
      fallbackBySpeaker,
      rate: lesson.settings.rate,
      volume: 1,
      gapSeconds: lesson.settings.gapSeconds,
    });
  }, [
    controller,
    voiceId,
    voiceBySpeaker,
    fallbackBySpeaker,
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
  const currentSpeaker = dialogueMode
    ? snapshot.currentItem?.speaker ??
      (displaySentence ? speakerAssignments.get(displaySentence.id) ?? null : null)
    : null;
  const activeQuestionNumber = snapshot.currentItem
    ? snapshot.currentItem.questionIndex + 1
    : 0;
  const displayNumber = showCurrentItem && activeQuestionNumber > 0
    ? activeQuestionNumber
    : playable.length > 0
      ? displayCursor + 1
      : 0;
  const total = playable.length;
  const answerSeconds = lesson?.settings.answerSeconds ?? 0;
  const assessmentGap = hideText && answerSeconds > 0;
  const gapPrefix = assessmentGap ? '답안 작성' : '다음 문장까지';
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
    let items = buildQueue(lesson.sentences, lesson.settings);
    if (items.length === 0) {
      showToast('재생할 문장이 없습니다. 문장을 먼저 입력해 주세요.', 'error');
      return;
    }
    if (assessmentGap) {
      items = withGapOverride(items, answerSeconds * 1000);
    }
    setCursor(0);
    setRevealed(false);
    setResumePoint(null);
    controller.start(items, 0);
  };

  const playSingle = (playableIndex: number) => {
    const entry = playable[playableIndex];
    if (!entry) return;
    setCursor(playableIndex);
    setResumePoint(null);
    controller.startSingle(
      buildSingleItem(
        entry.sentence,
        entry.index,
        lesson.settings.gapSeconds,
        speakerAssignments.get(entry.sentence.id) ?? null,
      ),
    );
  };

  const stopAndRemember = () => {
    const nextIndex =
      snapshot.status === 'gap'
        ? Math.min(snapshot.currentIndex + 1, snapshot.items.length - 1)
        : snapshot.currentIndex;
    if (snapshot.items.length > 0 && nextIndex >= 0) {
      const resumeItem = snapshot.items[nextIndex];
      const targetPlayable = resumeItem
        ? playable.findIndex((entry) => entry.index === resumeItem.sourceIndex)
        : -1;
      if (targetPlayable >= 0) setCursor(targetPlayable);
      setResumePoint({
        items: [...snapshot.items],
        index: nextIndex,
      });
    }
    controller.stop();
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
      stopAndRemember();
      return;
    }
    startAll();
  };

  const resumePlayback = () => {
    if (!resumePoint) return;
    const point = resumePoint;
    setResumePoint(null);
    controller.start(point.items, point.index);
  };

  const goNext = () => {
    if (snapshot.items.length > 0 && snapshot.status !== 'idle' && snapshot.status !== 'finished') {
      controller.next();
      return;
    }
    setResumePoint(null);
    setCursor((current) => Math.min(Math.max(0, playable.length - 1), current + 1));
  };

  const goPrevious = () => {
    if (snapshot.items.length > 0 && snapshot.status !== 'idle' && snapshot.status !== 'finished') {
      controller.previous();
      return;
    }
    setResumePoint(null);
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
    if (locked) {
      showToast('시험 잠금 중에는 텍스트 표시를 바꿀 수 없습니다.', 'info');
      return;
    }
    setHideText((previous) => {
      if (!previous) setRevealed(false);
      return !previous;
    });
  };

  const handleLock = () => {
    if (locked) {
      setUnlockOpen(true);
      return;
    }
    setLocked(true);
    setHideText(true);
    setRevealed(false);
    showToast('시험 잠금을 켰습니다. 설정과 텍스트가 잠깁니다.', 'success');
  };

  const handleReveal = () => {
    if (revealed) {
      setRevealed(false);
      return;
    }
    if (locked) {
      setRevealOpen(true);
      return;
    }
    setRevealed(true);
  };

  const handlePrint = () => {
    if (printAnswerSheet(lesson)) {
      showToast('답안지 인쇄 창을 열었습니다.', 'success');
    } else {
      showToast('팝업이 차단되었습니다. 브라우저의 팝업 허용을 확인해 주세요.', 'error');
    }
  };

  const handlePrepareAudio = () => {
    if (playable.length === 0) {
      showToast('준비할 문장이 없습니다.', 'error');
      return;
    }
    setPrepOpen(true);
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
    if (locked) {
      showToast('시험 잠금 중에는 설정을 바꿀 수 없습니다.', 'info');
      return;
    }
    updateLesson(lesson.id, (current) => ({
      ...current,
      settings: { ...current.settings, ...patch },
    }));
  };

  const changeTextScale = (value: PlayerTextScale) => {
    updatePreferences({ playerTextScale: value });
    const label =
      TEXT_SCALE_OPTIONS.find((option) => option.value === value)?.label ?? '보통';
    showToast(`문장 크기를 "${label}"로 바꿨습니다.`, 'success');
  };

  return (
    <div className={`player-shell text-scale-${playerTextScale}`}>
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
          <button
            type="button"
            className="icon-button player-icon"
            onClick={() => setSwitchOpen(true)}
            aria-label="다른 문장 세트로 바꾸기"
            title="다른 세트"
          >
            <Icon name="layers" />
          </button>
          <span className="player-count">
            <strong>{displayNumber}</strong>
            <span>/ {total || '—'}</span>
          </span>
          <button
            type="button"
            className="icon-button player-icon"
            onClick={() => setSettingsOpen(true)}
            aria-label="설정"
            disabled={locked}
            title={locked ? '시험 잠금 중에는 설정을 바꿀 수 없습니다' : '설정'}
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
            {statusLabel(snapshot.status, gapSeconds, gapPrefix)}
          </span>
          {hideText ? <span className="status-pill mode-pill">문제 모드</span> : null}
          {dialogueMode ? (
            <span className="status-pill soft dialogue-pill">
              <Icon name="layers" size={14} />
              남·여 대화
            </span>
          ) : null}
          {locked ? (
            <span className="status-pill soft lock-pill">
              <Icon name="key" size={14} />
              잠금
            </span>
          ) : null}
          {assessmentGap ? (
            <span className="status-pill soft">
              <Icon name="clock" size={14} />
              답안 {answerSeconds}초
            </span>
          ) : null}
          {lesson.settings.repeatCount > 1 ? (
            <span className="status-pill soft">
              <Icon name="repeat" size={14} />
              {lesson.settings.repeatCount}회 반복
            </span>
          ) : null}
        </div>

        <div className="player-content" aria-live="polite">
          {dialogueMode && currentSpeaker ? (
            <span
              className={`player-speaker player-speaker-${currentSpeaker}`}
            >
              {currentSpeaker === 'male' ? '남성' : '여성'}
            </span>
          ) : null}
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
                {displaySentence?.text || displaySentence?.speakText || '문장을 먼저 입력해 주세요.'}
              </p>
              {revealed ? <span className="answer-badge">정답 보기</span> : null}
            </div>
          )}
        </div>

        {snapshot.status === 'gap' ? (
          <div className="gap-counter" aria-live="polite">
            <span>{gapPrefix}</span>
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
          {resumePoint && snapshot.status === 'idle' ? (
            <button
              type="button"
              className="ghost-pill resume-pill"
              onClick={resumePlayback}
            >
              <Icon name="play" size={17} />
              이어 듣기 {resumePoint.index + 1}/{resumePoint.items.length}
            </button>
          ) : null}
          <button type="button" className="ghost-pill" onClick={replay}>
            <Icon name="repeat" size={17} />
            현재 문장 다시
          </button>
          <button type="button" className="ghost-pill" onClick={toggleAll}>
            <Icon name={isActive ? 'stop' : 'play'} size={17} />
            {isActive ? '전체 정지' : '전체 재생'}
          </button>
          <button
            type="button"
            className="ghost-pill"
            onClick={toggleHide}
            disabled={locked}
          >
            <Icon name={hideText ? 'eye' : 'eyeOff'} size={17} />
            {hideText ? '가리기 해제' : '텍스트 가리기'}
          </button>
          {hideText ? (
            <button type="button" className="ghost-pill" onClick={handleReveal}>
              <Icon name={revealed ? 'eyeOff' : 'eye'} size={17} />
              {revealed ? '다시 가리기' : '정답 보기'}
            </button>
          ) : null}
          <button type="button" className="ghost-pill" onClick={handleLock}>
            <Icon name={locked ? 'key' : 'check'} size={17} />
            {locked ? '잠금 해제' : '시험 잠금'}
          </button>
          <button type="button" className="ghost-pill" onClick={handlePrint}>
            <Icon name="download" size={17} />
            답안지 인쇄
          </button>
          <button type="button" className="ghost-pill" onClick={handlePrepareAudio}>
            <Icon name="sparkles" size={17} />
            오디오 준비
          </button>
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
          {dialogueMode ? (
            <button
              type="button"
              className="dock-field dialogue-voice-summary"
              onClick={() => setDialogueVoicesOpen(true)}
              disabled={locked || voices.length === 0}
              title={
                locked
                  ? '시험 잠금 중에는 목소리를 바꿀 수 없습니다'
                  : '남성·여성 대화 목소리 바꾸기'
              }
            >
              <span>대화 목소리</span>
              <strong>
                남 {voiceDisplayName(voices, maleDialogueVoiceId)} · 여{' '}
                {voiceDisplayName(voices, femaleDialogueVoiceId)}
              </strong>
            </button>
          ) : (
            <div className="dock-field voice-dock">
              <span>목소리</span>
              <VoiceSelect
                voices={voices}
                value={voiceId}
                onChange={(nextVoice) => updateSettings({ voiceId: nextVoice })}
                disabled={locked}
                variant="player"
              />
            </div>
          )}
          <label className="dock-field">
            <span>속도</span>
            <select
              value={lesson.settings.rate}
              onChange={(event) =>
                updateSettings({ rate: Number(event.target.value) })
              }
              disabled={locked}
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
              disabled={locked}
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
              disabled={locked}
            >
              {[1, 2, 3].map((value) => (
                <option key={value} value={value}>
                  {value}회
                </option>
              ))}
            </select>
          </label>
          <label className="dock-field">
            <span>문장 크기</span>
            <select
              value={playerTextScale}
              onChange={(event) =>
                changeTextScale(event.target.value as PlayerTextScale)
              }
              aria-label="문장 크기"
            >
              {TEXT_SCALE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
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
              disabled={locked || dialogueMode}
              title={
                dialogueMode
                  ? '대화 모드에서는 질문·대답 순서를 지키기 위해 순서 섞기를 사용하지 않습니다'
                  : undefined
              }
            />
            <Icon name="shuffle" size={15} />
            순서 섞기
            {dialogueMode ? ' (대화 모드에서는 사용 안 함)' : ''}
          </label>
          <label className="dock-field">
            <span>답안 시간</span>
            <select
              value={lesson.settings.answerSeconds}
              onChange={(event) =>
                updateSettings({ answerSeconds: Number(event.target.value) })
              }
              disabled={locked}
            >
              <option value={0}>간격 사용</option>
              {[10, 15, 20, 30, 45, 60].map((value) => (
                <option key={value} value={value}>
                  {value}초
                </option>
              ))}
            </select>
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
          <button
            type="button"
            className="shortcut-help-button"
            onClick={() => setHelpOpen(true)}
            aria-label="키보드 단축키와 수업 도움말 열기"
          >
            <kbd>?</kbd> 도움말
          </button>
        </div>
      </footer>

      <ConfirmDialog
        open={unlockOpen}
        title="시험 잠금을 해제할까요?"
        message={
          <>
            잠금을 풀면 목소리·속도·간격 설정과 텍스트 표시를 다시 바꿀 수 있습니다.
            평가 중에는 학생에게 설정이 노출되지 않도록 주의하세요.
          </>
        }
        confirmLabel="잠금 해제"
        onCancel={() => setUnlockOpen(false)}
        onConfirm={() => {
          setLocked(false);
          setUnlockOpen(false);
          showToast('시험 잠금을 해제했습니다.', 'success');
        }}
      />

      <ConfirmDialog
        open={revealOpen}
        title="정답을 보여줄까요?"
        message="잠금 중인 평가 화면에 영어 문장이 표시됩니다. 학생이 보는 화면인지 확인해 주세요."
        confirmLabel="정답 보기"
        onCancel={() => setRevealOpen(false)}
        onConfirm={() => {
          setRevealed(true);
          setRevealOpen(false);
        }}
      />

      {prepOpen ? (
        <AudioPrepDialog
          lesson={lesson}
          voiceId={voiceId}
          voiceBySpeaker={voiceBySpeaker}
          onClose={() => setPrepOpen(false)}
        />
      ) : null}

      {dialogueVoicesOpen && dialogueMode ? (
        <DialogueVoicesDialog
          lesson={lesson}
          voices={voices}
          onClose={() => setDialogueVoicesOpen(false)}
        />
      ) : null}

      {switchOpen ? (
        <LessonSwitchDialog
          currentLessonId={lesson.id}
          onClose={() => setSwitchOpen(false)}
        />
      ) : null}
    </div>
  );
}
