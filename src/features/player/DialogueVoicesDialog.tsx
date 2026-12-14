import { useEffect, useRef, useState } from 'react';
import type { Lesson, Speaker } from '../../types';
import type { TtsVoice } from '../../tts';
import { useAppStore } from '../../state/AppStore';
import {
  browserFallbackForGender,
  resolveDialogueVoicePair,
} from '../../lib/voice';
import { buildSpeakerAssignments } from '../../player/queue';
import { DialogueVoicePicker } from '../../components/DialogueVoicePicker';
import { Icon } from '../../components/icons';
import { Modal } from '../../components/Modal';

type DialogueVoicesDialogProps = {
  lesson: Lesson;
  voices: TtsVoice[];
  onClose: () => void;
};

export function DialogueVoicesDialog({
  lesson,
  voices,
  onClose,
}: DialogueVoicesDialogProps) {
  const { engine, preferences, updateLesson, showToast } = useAppStore();
  const [previewing, setPreviewing] = useState(false);
  const previewAbort = useRef<AbortController | null>(null);
  const pair = resolveDialogueVoicePair(
    voices,
    lesson.settings,
    preferences.engineMode,
  );

  useEffect(() => {
    return () => previewAbort.current?.abort();
  }, []);

  const patchDialogue = (patch: Partial<typeof lesson.settings>) => {
    updateLesson(lesson.id, (current) => ({
      ...current,
      settings: { ...current.settings, ...patch },
    }));
  };

  const preview = async () => {
    if (previewing) {
      previewAbort.current?.abort();
      return;
    }
    const assignments = buildSpeakerAssignments(
      lesson.sentences,
      lesson.settings,
    );
    const firstFor = (speaker: Speaker) =>
      lesson.sentences.find(
        (sentence) =>
          assignments.get(sentence.id) === speaker &&
          Boolean(sentence.text.trim() || sentence.speakText?.trim()),
      );
    const lines = (['male', 'female'] as Speaker[])
      .map((speaker) => ({
        speaker,
        sentence: firstFor(speaker),
        voiceId: speaker === 'male' ? pair.male : pair.female,
      }))
      .filter((line) => line.sentence && line.voiceId);

    if (lines.length === 0) {
      showToast('미리 들을 대사와 목소리를 먼저 확인해 주세요.', 'error');
      return;
    }

    previewAbort.current?.abort();
    const controller = new AbortController();
    previewAbort.current = controller;
    setPreviewing(true);
    try {
      for (const line of lines) {
        if (controller.signal.aborted) return;
        const sentence = line.sentence!;
        await engine.speak(
          sentence.speakText?.trim() || sentence.text.trim(),
          {
            voiceId: line.voiceId!,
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
          error instanceof Error ? error.message : '미리 듣기를 재생하지 못했습니다.',
          'error',
        );
      }
    } finally {
      if (previewAbort.current === controller) {
        previewAbort.current = null;
        setPreviewing(false);
      }
    }
  };

  return (
    <Modal
      title="대화 목소리"
      eyebrow="Two-speaker dialogue"
      size="md"
      onClose={onClose}
      footer={
        <button type="button" className="btn btn-primary" onClick={onClose}>
          확인
        </button>
      }
    >
      <div className="dialogue-settings dialogue-settings-modal">
        <div className="dialogue-voice-grid">
          <DialogueVoicePicker
            voices={voices}
            gender="male"
            value={pair.male}
            onChange={(voiceId) =>
              patchDialogue({ dialogueMaleVoiceId: voiceId })
            }
            label="남성 역할"
            disabled={voices.length === 0}
          />
          <DialogueVoicePicker
            voices={voices}
            gender="female"
            value={pair.female}
            onChange={(voiceId) =>
              patchDialogue({ dialogueFemaleVoiceId: voiceId })
            }
            label="여성 역할"
            disabled={voices.length === 0}
          />
        </div>

        <label className="field dialogue-start-field">
          <span className="field-label">먼저 말하는 사람</span>
          <select
            className="input"
            value={lesson.settings.dialogueStartSpeaker}
            onChange={(event) =>
              patchDialogue({
                dialogueStartSpeaker: event.target.value as Speaker,
              })
            }
          >
            <option value="male">남성</option>
            <option value="female">여성</option>
          </select>
        </label>

        {pair.warning ? (
          <p className="inline-message inline-message-info">{pair.warning}</p>
        ) : null}

        <button
          type="button"
          className="btn btn-secondary dialogue-preview-button"
          onClick={() => void preview()}
          disabled={voices.length === 0}
        >
          <Icon name={previewing ? 'stop' : 'play'} size={17} />
          {previewing ? '미리 듣기 정지' : '대화 미리 듣기'}
        </button>
        <p className="field-hint">
          문장은 대사 줄 순서대로 남·여가 자동 교대합니다. 수업 중에는 이 창에서
          목소리만 바꿀 수 있습니다.
        </p>
      </div>
    </Modal>
  );
}
