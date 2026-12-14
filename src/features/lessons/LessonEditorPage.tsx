import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
} from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { LessonSettings, Sentence, Speaker } from '../../types';
import type { TtsVoice } from '../../tts';
import { useAppStore } from '../../state/AppStore';
import {
  browserFallbackForGender,
  chooseDefaultVoice,
  chooseDialogueVoicePair,
  resolveDialogueVoicePair,
} from '../../lib/voice';
import { buildSpeakerAssignments } from '../../player/queue';
import { newSentence, lessonDisplayTitle } from '../../lib/utils';
import { Icon } from '../../components/icons';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { AppHeader } from '../../components/AppHeader';
import { DialogueVoicePicker } from '../../components/DialogueVoicePicker';
import { PasteSentencesModal } from './PasteSentencesModal';
import { VoiceSelect } from '../../components/VoiceSelect';

export function LessonEditorPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const {
    lessons,
    preferences,
    apiKey,
    engine,
    updateLesson,
    deleteLesson,
    deleteSentence,
    exportLessons,
    setSettingsOpen,
    saveStatus,
    showToast,
  } = useAppStore();
  const lesson = lessons.find((item) => item.id === id);

  const [voices, setVoices] = useState<TtsVoice[]>([]);
  const [voicesLoading, setVoicesLoading] = useState(true);
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [dialoguePreviewing, setDialoguePreviewing] = useState(false);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const previewAbort = useRef<AbortController | null>(null);

  useEffect(() => {
    let active = true;
    setVoicesLoading(true);
    engine
      .listVoices()
      .then((list) => {
        if (active) setVoices(list);
      })
      .catch(() => {
        if (active) setVoices([]);
      })
      .finally(() => {
        if (active) setVoicesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [engine, apiKey]);

  useEffect(() => {
    if (!lesson?.settings.dialogueMode || voices.length === 0) return;
    const pair = chooseDialogueVoicePair(voices, preferences.engineMode);
    const needMale =
      !lesson.settings.dialogueMaleVoiceId && Boolean(pair.male);
    const needFemale =
      !lesson.settings.dialogueFemaleVoiceId && Boolean(pair.female);
    if (!needMale && !needFemale) return;
    updateLesson(lesson.id, (current) => {
      if (!current.settings.dialogueMode) return current;
      const male =
        current.settings.dialogueMaleVoiceId ?? pair.male ?? null;
      const female =
        current.settings.dialogueFemaleVoiceId ?? pair.female ?? null;
      if (
        male === current.settings.dialogueMaleVoiceId &&
        female === current.settings.dialogueFemaleVoiceId
      ) {
        return current;
      }
      return {
        ...current,
        settings: {
          ...current.settings,
          dialogueMaleVoiceId: male,
          dialogueFemaleVoiceId: female,
        },
      };
    });
  }, [
    lesson?.id,
    lesson?.settings.dialogueFemaleVoiceId,
    lesson?.settings.dialogueMaleVoiceId,
    lesson?.settings.dialogueMode,
    preferences.engineMode,
    updateLesson,
    voices,
  ]);

  useEffect(() => {
    if (!focusId) return;
    const element = document.querySelector<HTMLTextAreaElement>(
      `[data-sentence-id="${focusId}"] textarea`,
    );
    element?.focus();
    setFocusId(null);
  }, [focusId]);

  useEffect(() => {
    return () => previewAbort.current?.abort();
  }, []);

  if (!lesson) {
    return (
      <div className="app-shell">
        <AppHeader />
        <main className="app-main narrow">
          <div className="empty-state compact">
            <h2>문장 세트를 찾을 수 없습니다</h2>
            <p>삭제되었거나 주소가 잘못되었습니다.</p>
            <Link to="/" className="btn btn-primary">
              자료 목록으로
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const savedVoiceId = lesson.settings.voiceId;
  const defaultVoiceId = savedVoiceId ?? chooseDefaultVoice(voices, preferences.engineMode);
  const validSentences = lesson.sentences.filter(
    (sentence) => sentence.text.trim() || sentence.speakText?.trim(),
  );
  const canPlay = validSentences.length > 0;
  const dialoguePair = resolveDialogueVoicePair(
    voices,
    lesson.settings,
    preferences.engineMode,
  );
  const dialogueAssignments = buildSpeakerAssignments(
    lesson.sentences,
    lesson.settings,
  );
  const unitLabel = lesson.settings.dialogueMode ? '대사' : '문장';

  const patchSettings = (patch: Partial<LessonSettings>) => {
    updateLesson(lesson.id, (current) => ({
      ...current,
      settings: { ...current.settings, ...patch },
    }));
  };

  const updateSentence = (sentenceId: string, patch: Partial<Sentence>) => {
    updateLesson(lesson.id, (current) => ({
      ...current,
      sentences: current.sentences.map((sentence) =>
        sentence.id === sentenceId ? { ...sentence, ...patch } : sentence,
      ),
    }));
  };

  const setDialogueMode = (enabled: boolean) => {
    if (!enabled) {
      previewAbort.current?.abort();
      setPreviewingId(null);
      setDialoguePreviewing(false);
      patchSettings({ dialogueMode: false });
      return;
    }
    const pair = chooseDialogueVoicePair(voices, preferences.engineMode);
    patchSettings({
      dialogueMode: true,
      shuffle: false,
      ...(!lesson.settings.dialogueMaleVoiceId && pair.male
        ? { dialogueMaleVoiceId: pair.male }
        : {}),
      ...(!lesson.settings.dialogueFemaleVoiceId && pair.female
        ? { dialogueFemaleVoiceId: pair.female }
        : {}),
    });
    showToast(
      lesson.settings.shuffle
        ? '대화 모드를 켜고 순서 섞기를 껐습니다. 각 줄이 남·여 순서로 재생됩니다.'
        : '대화 모드를 켰습니다. 각 줄이 남·여 순서로 재생됩니다.',
      'success',
    );
  };

  const insertSentenceAfter = (
    sentenceId: string,
    rows: Sentence[],
  ): string | null => {
    if (rows.length === 0) return null;
    updateLesson(lesson.id, (current) => {
      const index = current.sentences.findIndex(
        (sentence) => sentence.id === sentenceId,
      );
      if (index < 0) return current;
      const sentences = [...current.sentences];
      sentences.splice(index + 1, 0, ...rows);
      return { ...current, sentences };
    });
    setFocusId(rows[0]!.id);
    return rows[0]!.id;
  };

  const handleSentenceKeyDown = (
    event: KeyboardEvent<HTMLTextAreaElement>,
    sentence: Sentence,
  ) => {
    if (!lesson.settings.dialogueMode) return;
    if (event.key !== 'Enter' || event.shiftKey) return;
    if (event.nativeEvent.isComposing) return;
    event.preventDefault();
    insertSentenceAfter(sentence.id, [newSentence()]);
  };

  const handleSentencePaste = (
    event: ClipboardEvent<HTMLTextAreaElement>,
    sentence: Sentence,
  ) => {
    if (!lesson.settings.dialogueMode) return;
    const pasted = event.clipboardData.getData('text/plain');
    if (!/[\r\n]/.test(pasted)) return;
    event.preventDefault();
    const lines = pasted
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const rows = lines.map((line) => newSentence(line));
    const currentSentence = lesson.sentences.find(
      (item) => item.id === sentence.id,
    );
    const isEmpty =
      currentSentence &&
      !currentSentence.text.trim() &&
      !currentSentence.speakText?.trim();

    updateLesson(lesson.id, (current) => {
      const index = current.sentences.findIndex(
        (item) => item.id === sentence.id,
      );
      if (index < 0) return current;
      const sentences = [...current.sentences];
      if (isEmpty) {
        sentences.splice(index, 1, ...rows);
      } else {
        sentences.splice(index + 1, 0, ...rows);
      }
      return { ...current, sentences };
    });
    setFocusId(rows[0]?.id ?? null);
  };

  const addSentence = () => {
    const sentence = newSentence();
    updateLesson(lesson.id, (current) => ({
      ...current,
      sentences: [...current.sentences, sentence],
    }));
    setFocusId(sentence.id);
  };

  const removeSentence = (sentenceId: string) => {
    deleteSentence(lesson.id, sentenceId);
  };

  const moveSentence = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= lesson.sentences.length) return;
    updateLesson(lesson.id, (current) => {
      const sentences = [...current.sentences];
      const [item] = sentences.splice(index, 1);
      if (!item) return current;
      sentences.splice(target, 0, item);
      return { ...current, sentences };
    });
  };

  const moveSentenceTo = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0) return;
    updateLesson(lesson.id, (current) => {
      const sentences = [...current.sentences];
      const [item] = sentences.splice(from, 1);
      if (!item) return current;
      sentences.splice(Math.min(to, sentences.length), 0, item);
      return { ...current, sentences };
    });
  };

  const handlePreview = async (sentence: Sentence) => {
    const speakText = sentence.speakText?.trim() || sentence.text.trim();
    if (!speakText) {
      showToast('문장을 먼저 입력해 주세요.', 'error');
      return;
    }
    if (previewingId === sentence.id) {
      previewAbort.current?.abort();
      setPreviewingId(null);
      return;
    }
    previewAbort.current?.abort();
    setDialoguePreviewing(false);
    const speaker = dialogueAssignments.get(sentence.id);
    const speakerVoiceId =
      lesson.settings.dialogueMode && speaker
        ? speaker === 'male'
          ? dialoguePair.male
          : dialoguePair.female
        : null;
    const voiceId = speakerVoiceId ?? defaultVoiceId;
    const controller = new AbortController();
    previewAbort.current = controller;
    setPreviewingId(sentence.id);
    try {
      await engine.speak(speakText, {
        voiceId,
        fallbackVoiceId: speaker
          ? browserFallbackForGender(voices, speaker) ?? undefined
          : undefined,
        rate: lesson.settings.rate,
        volume: 1,
        signal: controller.signal,
      });
    } catch (error) {
      if (!controller.signal.aborted) {
        showToast(
          error instanceof Error
            ? error.message
            : '미리 듣기를 재생하지 못했습니다.',
          'error',
        );
      }
    } finally {
      if (previewAbort.current === controller) {
        setPreviewingId(null);
        previewAbort.current = null;
      }
    }
  };

  const handleDialoguePreview = async () => {
    if (dialoguePreviewing) {
      previewAbort.current?.abort();
      setDialoguePreviewing(false);
      return;
    }

    const lines: { speaker: Speaker; sentence: Sentence; voiceId: string }[] = [];
    for (const speaker of ['male', 'female'] as Speaker[]) {
      const sentence = lesson.sentences.find(
        (item) =>
          dialogueAssignments.get(item.id) === speaker &&
          Boolean(item.text.trim() || item.speakText?.trim()),
      );
      const voiceId = speaker === 'male' ? dialoguePair.male : dialoguePair.female;
      if (sentence && voiceId) lines.push({ speaker, sentence, voiceId });
    }

    if (lines.length === 0) {
      showToast('미리 들을 대사와 남녀 목소리를 먼저 확인해 주세요.', 'error');
      return;
    }

    previewAbort.current?.abort();
    setPreviewingId(null);
    const controller = new AbortController();
    previewAbort.current = controller;
    setDialoguePreviewing(true);
    try {
      for (const line of lines) {
        if (controller.signal.aborted) return;
        await engine.speak(
          line.sentence.speakText?.trim() || line.sentence.text.trim(),
          {
            voiceId: line.voiceId,
            fallbackVoiceId:
              browserFallbackForGender(voices, line.speaker) ?? undefined,
            rate: lesson.settings.rate,
            volume: 1,
            signal: controller.signal,
          },
        );
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        showToast(
          error instanceof Error
            ? error.message
            : '대화 미리 듣기를 재생하지 못했습니다.',
          'error',
        );
      }
    } finally {
      if (previewAbort.current === controller) {
        setDialoguePreviewing(false);
        previewAbort.current = null;
      }
    }
  };

  const handleDelete = () => {
    deleteLesson(lesson.id);
    setDeleteOpen(false);
    navigate('/');
  };

  return (
    <div className="app-shell">
      <AppHeader />
      <main className="app-main editor-main">
        <div className="editor-toolbar">
          <Link to="/" className="back-link">
            <Icon name="back" size={18} />
            자료 목록
          </Link>
          <span className={`save-chip save-${saveStatus}`}>
            {saveStatus === 'saving'
              ? '저장 중…'
              : saveStatus === 'error'
                ? '저장 실패'
                : '저장됨'}
          </span>
          <div className="editor-toolbar-actions">
            <button
              type="button"
              className="icon-button bordered"
              onClick={() => exportLessons(lesson.id)}
              aria-label="이 세트 JSON 내보내기"
            >
              <Icon name="download" />
            </button>
            <button
              type="button"
              className="icon-button bordered danger"
              onClick={() => setDeleteOpen(true)}
              aria-label="이 세트 삭제"
            >
              <Icon name="trash" />
            </button>
            <button
              type="button"
              className="btn btn-primary btn-pulse"
              disabled={!canPlay}
              onClick={() => navigate(`/lesson/${lesson.id}/play`)}
            >
              <Icon name="play" size={18} />
              수업 모드로
            </button>
          </div>
        </div>

        <section className="editor-header">
          <input
            className="title-input"
            value={lesson.title}
            onChange={(event) =>
              updateLesson(lesson.id, { title: event.target.value })
            }
            placeholder="문장 세트 제목"
            aria-label="문장 세트 제목"
            maxLength={100}
          />
          <input
            className="description-input"
            value={lesson.description ?? ''}
            onChange={(event) =>
              updateLesson(lesson.id, { description: event.target.value })
            }
            placeholder="설명 (선택) — 예: 3단원 듣기 평가"
            aria-label="문장 세트 설명"
            maxLength={300}
          />
        </section>

        <section className="editor-settings" aria-label="재생 설정">
          <div className="field voice-field">
            <span className="field-label">목소리</span>
            <VoiceSelect
              voices={voices}
              value={defaultVoiceId}
              onChange={(voiceId) => patchSettings({ voiceId })}
              disabled={voicesLoading}
            />
            {voicesLoading ? (
              <span className="field-hint">음성 목록 불러오는 중…</span>
            ) : null}
            {!apiKey ? (
              <button
                type="button"
                className="inline-link"
                onClick={() => setSettingsOpen(true)}
              >
                Gemini 음성을 쓰려면 API 키를 설정하세요
              </button>
            ) : null}
          </div>

          <label className="field rate-field">
            <span className="field-label">
              속도 <output>{lesson.settings.rate.toFixed(2)}×</output>
            </span>
            <input
              type="range"
              min="0.6"
              max="1.2"
              step="0.05"
              value={lesson.settings.rate}
              onChange={(event) =>
                patchSettings({ rate: Number(event.target.value) })
              }
            />
          </label>

          <label className="field">
            <span className="field-label">{unitLabel} 사이 간격</span>
            <select
              className="input"
              value={lesson.settings.gapSeconds}
              onChange={(event) =>
                patchSettings({ gapSeconds: Number(event.target.value) })
              }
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
              value={lesson.settings.repeatCount}
              onChange={(event) =>
                patchSettings({ repeatCount: Number(event.target.value) })
              }
            >
              {[1, 2, 3].map((value) => (
                <option key={value} value={value}>
                  {value}회
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span className="field-label">답안 시간</span>
            <select
              className="input"
              value={lesson.settings.answerSeconds}
              onChange={(event) =>
                patchSettings({ answerSeconds: Number(event.target.value) })
              }
            >
              <option value={0}>간격 사용</option>
              {[10, 15, 20, 30, 45, 60].map((value) => (
                <option key={value} value={value}>
                  {value}초
                </option>
              ))}
            </select>
          </label>

          <label className="checkbox shuffle-check">
            <input
              type="checkbox"
              checked={lesson.settings.shuffle}
              onChange={(event) =>
                patchSettings({ shuffle: event.target.checked })
              }
              disabled={lesson.settings.dialogueMode}
              title={
                lesson.settings.dialogueMode
                  ? '대화 모드에서는 질문·대답 순서를 지키기 위해 순서 섞기를 사용하지 않습니다'
                  : undefined
              }
            />
            <span>
              순서 섞기
              {lesson.settings.dialogueMode ? ' (대화 모드에서는 사용 안 함)' : ''}
            </span>
          </label>
        </section>

        <section className="dialogue-section" aria-label="남녀 대화 설정">
          <div className="dialogue-heading">
            <div>
              <p className="eyebrow">Dialogue</p>
              <h2>두 사람 대화로 읽기</h2>
              <p className="dialogue-description">
                한 줄을 한 사람의 대사로 보고 남성·여성 목소리를 번갈아
                재생합니다. Enter는 새 대사, Shift+Enter는 같은 대사 안 줄바꿈입니다.
              </p>
            </div>
            <label className="checkbox dialogue-toggle">
              <input
                type="checkbox"
                checked={lesson.settings.dialogueMode}
                onChange={(event) => setDialogueMode(event.target.checked)}
              />
              <span>{lesson.settings.dialogueMode ? '대화 모드 켜짐' : '대화 모드'}</span>
            </label>
          </div>

          {lesson.settings.dialogueMode ? (
            <div className="dialogue-panel">
              <div className="dialogue-voice-grid">
                <DialogueVoicePicker
                  voices={voices}
                  gender="male"
                  value={dialoguePair.male}
                  onChange={(voiceId) =>
                    patchSettings({ dialogueMaleVoiceId: voiceId })
                  }
                  label="남성 역할"
                  disabled={voicesLoading}
                />
                <DialogueVoicePicker
                  voices={voices}
                  gender="female"
                  value={dialoguePair.female}
                  onChange={(voiceId) =>
                    patchSettings({ dialogueFemaleVoiceId: voiceId })
                  }
                  label="여성 역할"
                  disabled={voicesLoading}
                />
              </div>

              <div className="dialogue-actions">
                <label className="field dialogue-start-field">
                  <span className="field-label">먼저 말하는 사람</span>
                  <select
                    className="input"
                    value={lesson.settings.dialogueStartSpeaker}
                    onChange={(event) =>
                      patchSettings({
                        dialogueStartSpeaker: event.target.value as Speaker,
                      })
                    }
                  >
                    <option value="male">남성</option>
                    <option value="female">여성</option>
                  </select>
                </label>
                <button
                  type="button"
                  className="btn btn-secondary dialogue-preview-button"
                  onClick={() => void handleDialoguePreview()}
                  disabled={voices.length === 0}
                >
                  <Icon
                    name={dialoguePreviewing ? 'stop' : 'play'}
                    size={17}
                  />
                  {dialoguePreviewing ? '미리 듣기 정지' : '대화 미리 듣기'}
                </button>
              </div>

              {dialoguePair.warning ? (
                <p className="inline-message inline-message-info">
                  {dialoguePair.warning}
                </p>
              ) : null}
              <p className="dialogue-hint">
                문장은 대사 줄 순서대로 자동 교대합니다. 같은 사람이 두 줄 연속
                말하면 그 대사의 화자만 남 또는 여로 바꾸세요.
              </p>
            </div>
          ) : (
            <p className="dialogue-off-hint">
              기존처럼 한 목소리로 읽습니다. 필요할 때만 대화 모드를 켜세요.
            </p>
          )}
        </section>

        <section className="sentence-section" aria-labelledby="sentences-title">
          <div className="section-heading compact">
            <div>
              <p className="eyebrow">Script</p>
              <h2 id="sentences-title">
                {lesson.settings.dialogueMode ? '대사' : '문장'}{' '}
                <span className="count-badge">{lesson.sentences.length}</span>
              </h2>
            </div>
            <p className="section-hint">
              {lesson.settings.dialogueMode
                ? '한 줄에 한 대사씩 입력하세요. Enter로 다음 대사를 만듭니다.'
                : '한 줄에 한 문장씩 입력하세요.'}
            </p>
          </div>

          <div className="sentence-list">
            {lesson.sentences.map((sentence, index) => (
              <article
                className={`sentence-row ${draggedIndex === index ? 'is-dragging' : ''}`}
                key={sentence.id}
                data-sentence-id={sentence.id}
              >
                <div
                  className="sentence-number"
                  draggable
                  title="끌어서 순서 변경"
                  onDragStart={(event) => {
                    setDraggedIndex(index);
                    event.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    if (draggedIndex !== null) {
                      moveSentenceTo(draggedIndex, index);
                    }
                    setDraggedIndex(null);
                  }}
                  onDragEnd={() => setDraggedIndex(null)}
                >
                  {index + 1}
                </div>
                <div className="sentence-body">
                  <textarea
                    className="sentence-textarea"
                    value={sentence.text}
                    rows={2}
                    placeholder={
                      lesson.settings.dialogueMode
                        ? '한 줄에 한 대사씩 입력하세요'
                        : '영어 문장을 입력하세요'
                    }
                    aria-label={`${index + 1}번 ${
                      lesson.settings.dialogueMode ? '대사' : '문장'
                    }`}
                    maxLength={500}
                    onChange={(event) =>
                      updateSentence(sentence.id, { text: event.target.value })
                    }
                    onKeyDown={(event) =>
                      handleSentenceKeyDown(event, sentence)
                    }
                    onPaste={(event) => handleSentencePaste(event, sentence)}
                  />
                  {lesson.settings.dialogueMode ? (
                    <label className="sentence-speaker">
                      <span>화자</span>
                      <select
                        value={sentence.speaker ?? ''}
                        onChange={(event) =>
                          updateSentence(sentence.id, {
                            speaker: event.target.value
                              ? (event.target.value as Speaker)
                              : undefined,
                          })
                        }
                        aria-label={`${index + 1}번 대사 화자`}
                      >
                        <option value="">자동</option>
                        <option value="male">남</option>
                        <option value="female">여</option>
                      </select>
                    </label>
                  ) : null}
                  <details className="sentence-details">
                    <summary>
                      뜻 · 발음 · 메모
                      {sentence.speakText?.trim() ? (
                        <span className="detail-chip">발음 교정</span>
                      ) : null}
                      {sentence.gapSeconds || sentence.repeatCount ? (
                        <span className="detail-chip">개별 설정</span>
                      ) : null}
                      {(sentence.translation?.trim() || sentence.note?.trim()) && (
                        <span className="detail-dot" aria-label="내용 있음" />
                      )}
                    </summary>
                    <div className="sentence-detail-fields">
                      <label className="field">
                        <span className="field-label">우리말 뜻</span>
                        <input
                          className="input"
                          value={sentence.translation ?? ''}
                          placeholder="학생에게 보여줄 뜻 (선택)"
                          maxLength={500}
                          onChange={(event) =>
                            updateSentence(sentence.id, {
                              translation: event.target.value,
                            })
                          }
                        />
                      </label>
                      <label className="field">
                        <span className="field-label">교사용 메모</span>
                        <input
                          className="input"
                          value={sentence.note ?? ''}
                          placeholder="발음 주의점, 출처 등 (선택)"
                          maxLength={1000}
                          onChange={(event) =>
                            updateSentence(sentence.id, {
                              note: event.target.value,
                            })
                          }
                        />
                      </label>
                      <label className="field field-full">
                        <span className="field-label">TTS 읽기 텍스트</span>
                        <input
                          className="input"
                          value={sentence.speakText ?? ''}
                          placeholder="비우면 위 문장을 그대로 읽습니다. 예: I read → I red"
                          maxLength={500}
                          onChange={(event) =>
                            updateSentence(sentence.id, {
                              speakText: event.target.value,
                            })
                          }
                        />
                      </label>
                      <label className="field">
                        <span className="field-label">{unitLabel} 간격</span>
                        <select
                          className="input"
                          value={sentence.gapSeconds ?? ''}
                          onChange={(event) =>
                            updateSentence(sentence.id, {
                              gapSeconds:
                                event.target.value === ''
                                  ? undefined
                                  : Number(event.target.value),
                            })
                          }
                        >
                          <option value="">
                            전체 설정 ({lesson.settings.gapSeconds}초)
                          </option>
                          {[1, 2, 3, 4, 5, 6, 8, 10].map((value) => (
                            <option key={value} value={value}>
                              {value}초
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="field">
                        <span className="field-label">{unitLabel} 반복</span>
                        <select
                          className="input"
                          value={sentence.repeatCount ?? ''}
                          onChange={(event) =>
                            updateSentence(sentence.id, {
                              repeatCount:
                                event.target.value === ''
                                  ? undefined
                                  : Number(event.target.value),
                            })
                          }
                        >
                          <option value="">
                            전체 설정 ({lesson.settings.repeatCount}회)
                          </option>
                          {[1, 2, 3].map((value) => (
                            <option key={value} value={value}>
                              {value}회
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </details>
                </div>
                <div className="sentence-actions">
                  <button
                    type="button"
                    className={`icon-button ${previewingId === sentence.id ? 'is-playing' : ''}`}
                    onClick={() => handlePreview(sentence)}
                    aria-label={
                      previewingId === sentence.id
                        ? `${index + 1}번 ${unitLabel} 미리 듣기 정지`
                        : `${index + 1}번 ${unitLabel} 미리 듣기`
                    }
                    disabled={
                      !sentence.text.trim() && !sentence.speakText?.trim()
                    }
                  >
                    <Icon
                      name={previewingId === sentence.id ? 'stop' : 'play'}
                      size={18}
                    />
                  </button>
                  <div className="reorder-actions">
                    <button
                      type="button"
                      className="icon-button small"
                      onClick={() => moveSentence(index, -1)}
                      disabled={index === 0}
                      aria-label={`${index + 1}번 ${unitLabel} 위로`}
                    >
                      <Icon name="up" size={16} />
                    </button>
                    <button
                      type="button"
                      className="icon-button small"
                      onClick={() => moveSentence(index, 1)}
                      disabled={index === lesson.sentences.length - 1}
                      aria-label={`${index + 1}번 ${unitLabel} 아래로`}
                    >
                      <Icon name="down" size={16} />
                    </button>
                  </div>
                  <button
                    type="button"
                    className="icon-button small danger"
                    onClick={() => removeSentence(sentence.id)}
                    aria-label={`${index + 1}번 ${unitLabel} 삭제`}
                  >
                    <Icon name="trash" size={16} />
                  </button>
                </div>
              </article>
            ))}
          </div>

          <div className="sentence-add-row">
            <button type="button" className="add-sentence" onClick={addSentence}>
              <Icon name="plus" size={19} />
              {unitLabel} 추가
            </button>
            <button
              type="button"
              className="add-sentence"
              onClick={() => setPasteOpen(true)}
            >
              <Icon name="upload" size={19} />
              여러 {unitLabel} 붙여넣기
            </button>
          </div>
        </section>

        <div className="editor-bottom">
          <div>
            <strong>{validSentences.length}{unitLabel}</strong>
            <span> 준비됨</span>
          </div>
          <div className="editor-bottom-actions">
            {!apiKey ? (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setSettingsOpen(true)}
              >
                <Icon name="key" size={17} />
                Gemini 키 설정
              </button>
            ) : null}
            <button
              type="button"
              className="btn btn-primary"
              disabled={!canPlay}
              onClick={() => navigate(`/lesson/${lesson.id}/play`)}
            >
              <Icon name="play" size={18} />
              수업 모드로
            </button>
          </div>
        </div>
      </main>

      {pasteOpen ? (
        <PasteSentencesModal lesson={lesson} onClose={() => setPasteOpen(false)} />
      ) : null}

      <ConfirmDialog
        open={deleteOpen}
        title="문장 세트를 삭제할까요?"
        message={
          <>
            <strong>{lessonDisplayTitle(lesson)}</strong> 세트와 안의 문장이 모두 사라집니다.
            삭제 후 화면 아래 <strong>실행 취소</strong>로 되돌릴 수 있습니다.
          </>
        }
        confirmLabel="삭제"
        danger
        onCancel={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
