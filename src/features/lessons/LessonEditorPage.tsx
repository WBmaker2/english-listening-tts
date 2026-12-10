import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { LessonSettings, Sentence } from '../../types';
import type { TtsVoice } from '../../tts';
import { useAppStore } from '../../state/AppStore';
import { chooseDefaultVoice } from '../../lib/voice';
import { newSentence, lessonDisplayTitle } from '../../lib/utils';
import { Icon } from '../../components/icons';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { AppHeader } from '../../components/AppHeader';
import { PasteSentencesModal } from './PasteSentencesModal';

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
  const savedVoiceMissing =
    Boolean(savedVoiceId) && !voices.some((voice) => voice.id === savedVoiceId);
  const validSentences = lesson.sentences.filter(
    (sentence) => sentence.text.trim() || sentence.speakText?.trim(),
  );
  const canPlay = validSentences.length > 0;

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

  const addSentence = () => {
    const sentence = newSentence();
    updateLesson(lesson.id, (current) => ({
      ...current,
      sentences: [...current.sentences, sentence],
    }));
    setFocusId(sentence.id);
  };

  const removeSentence = (sentenceId: string) => {
    updateLesson(lesson.id, (current) => ({
      ...current,
      sentences: current.sentences.filter((sentence) => sentence.id !== sentenceId),
    }));
    showToast('문장을 삭제했습니다.', 'success');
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
    const controller = new AbortController();
    previewAbort.current = controller;
    setPreviewingId(sentence.id);
    try {
      await engine.speak(speakText, {
        voiceId: defaultVoiceId,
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
          <label className="field voice-field">
            <span className="field-label">목소리</span>
            <select
              className="input"
              value={defaultVoiceId}
              onChange={(event) => patchSettings({ voiceId: event.target.value })}
              disabled={voicesLoading}
            >
              {voicesLoading ? <option>음성 목록 불러오는 중…</option> : null}
              {savedVoiceMissing ? (
                <option value={savedVoiceId ?? ''}>
                  {savedVoiceId?.startsWith('gemini:')
                    ? `Gemini ${savedVoiceId.slice(7)} (키 필요)`
                    : '저장된 음성'}
                </option>
              ) : null}
              <optgroup label="브라우저 음성 (무료)">
                {voices
                  .filter((voice) => voice.engine === 'browser')
                  .map((voice) => (
                    <option key={voice.id} value={voice.id}>
                      {voice.name} · {voice.lang}
                      {voice.natural ? ' · 자연 음성' : ''}
                    </option>
                  ))}
              </optgroup>
              {voices.some((voice) => voice.engine === 'gemini') ? (
                <optgroup label="Gemini 음성 (API 키 필요)">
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
            {!apiKey ? (
              <button
                type="button"
                className="inline-link"
                onClick={() => setSettingsOpen(true)}
              >
                Gemini 음성을 쓰려면 API 키를 설정하세요
              </button>
            ) : null}
          </label>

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
            <span className="field-label">문장 사이 간격</span>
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
            />
            <span>순서 섞기</span>
          </label>
        </section>

        <section className="sentence-section" aria-labelledby="sentences-title">
          <div className="section-heading compact">
            <div>
              <p className="eyebrow">Script</p>
              <h2 id="sentences-title">
                문장 <span className="count-badge">{lesson.sentences.length}</span>
              </h2>
            </div>
            <p className="section-hint">한 줄에 한 문장씩 입력하세요.</p>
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
                    placeholder="영어 문장을 입력하세요"
                    aria-label={`${index + 1}번 문장`}
                    maxLength={500}
                    onChange={(event) =>
                      updateSentence(sentence.id, { text: event.target.value })
                    }
                  />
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
                        <span className="field-label">문장 간격</span>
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
                        <span className="field-label">문장 반복</span>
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
                        ? `${index + 1}번 문장 미리 듣기 정지`
                        : `${index + 1}번 문장 미리 듣기`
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
                      aria-label={`${index + 1}번 문장 위로`}
                    >
                      <Icon name="up" size={16} />
                    </button>
                    <button
                      type="button"
                      className="icon-button small"
                      onClick={() => moveSentence(index, 1)}
                      disabled={index === lesson.sentences.length - 1}
                      aria-label={`${index + 1}번 문장 아래로`}
                    >
                      <Icon name="down" size={16} />
                    </button>
                  </div>
                  <button
                    type="button"
                    className="icon-button small danger"
                    onClick={() => removeSentence(sentence.id)}
                    aria-label={`${index + 1}번 문장 삭제`}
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
              문장 추가
            </button>
            <button
              type="button"
              className="add-sentence"
              onClick={() => setPasteOpen(true)}
            >
              <Icon name="upload" size={19} />
              여러 문장 붙여넣기
            </button>
          </div>
        </section>

        <div className="editor-bottom">
          <div>
            <strong>{validSentences.length}문장</strong>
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
            되돌릴 수 없습니다.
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
