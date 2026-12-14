import { useEffect, useMemo, useRef, useState } from 'react';
import type { Lesson, Speaker } from '../../types';
import { useAppStore } from '../../state/AppStore';
import { buildQueue } from '../../player/queue';
import { Icon } from '../../components/icons';
import { Modal } from '../../components/Modal';

type AudioPrepDialogProps = {
  lesson: Lesson;
  voiceId: string;
  voiceBySpeaker?: Partial<Record<Speaker, string>>;
  onClose: () => void;
};

type PrepItem = {
  text: string;
  voiceId: string;
};

export function AudioPrepDialog({
  lesson,
  voiceId,
  voiceBySpeaker,
  onClose,
}: AudioPrepDialogProps) {
  const { engine, showToast } = useAppStore();
  const [status, setStatus] = useState<'idle' | 'running' | 'done'>('idle');
  const [progress, setProgress] = useState(0);
  const [failures, setFailures] = useState(0);
  const [total, setTotal] = useState(0);
  const cancelled = useRef(false);

  useEffect(() => {
    return () => {
      cancelled.current = true;
    };
  }, []);

  const prepItems = useMemo(() => {
    const queue = buildQueue(lesson.sentences, lesson.settings);
    const seen = new Set<string>();
    const items: PrepItem[] = [];
    for (const item of queue) {
      const text = item.speakText.trim();
      if (!text) continue;
      const itemVoiceId =
        (item.speaker && voiceBySpeaker?.[item.speaker]) || voiceId;
      const key = `${itemVoiceId}|${text}`;
      if (seen.has(key)) continue;
      seen.add(key);
      items.push({ text, voiceId: itemVoiceId });
    }
    return items;
  }, [lesson.sentences, lesson.settings, voiceBySpeaker, voiceId]);

  const geminiItems = useMemo(
    () => prepItems.filter((item) => item.voiceId.startsWith('gemini:')),
    [prepItems],
  );
  const browserCount = prepItems.length - geminiItems.length;
  const isGemini = geminiItems.length > 0;
  const hasKey = engine.hasGemini();

  const start = async () => {
    if (!isGemini) {
      showToast('브라우저 음성은 미리 준비할 필요가 없습니다.', 'info');
      return;
    }
    if (!hasKey) {
      showToast('Gemini API 키를 먼저 설정해 주세요.', 'error');
      return;
    }
    cancelled.current = false;
    setStatus('running');
    setProgress(0);
    setFailures(0);
    setTotal(geminiItems.length);
    let failed = 0;
    for (let index = 0; index < geminiItems.length; index += 1) {
      if (cancelled.current) return;
      const item = geminiItems[index]!;
      try {
        await engine.prefetch(item.text, item.voiceId);
      } catch {
        failed += 1;
      }
      if (cancelled.current) return;
      setProgress(index + 1);
      setFailures(failed);
    }
    setStatus('done');
  };

  return (
    <Modal
      title="오디오 미리 준비"
      eyebrow="Offline classroom pack"
      size="md"
      onClose={() => {
        cancelled.current = true;
        onClose();
      }}
      footer={
        status === 'done' ? (
          <button type="button" className="btn btn-primary" onClick={onClose}>
            확인
          </button>
        ) : (
          <>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                cancelled.current = true;
                onClose();
              }}
            >
              {status === 'running' ? '중단하고 닫기' : '취소'}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={start}
              disabled={
                status === 'running' ||
                geminiItems.length === 0 ||
                !isGemini ||
                !hasKey
              }
            >
              <Icon name="download" size={18} />
              {status === 'running' ? '준비 중…' : '준비 시작'}
            </button>
          </>
        )
      }
    >
      <div className="prep-summary">
        <span className="prep-icon">
          <Icon name="download" size={24} />
        </span>
        <div>
          <strong>
            {geminiItems.length}개 Gemini 대사
            {browserCount > 0 ? ` · 브라우저 ${browserCount}개` : ''}
          </strong>
          <p>
            Gemini 음성을 미리 만들어 브라우저에 저장합니다. 같은 대사와 같은
            목소리 조합은 한 번만 생성하며, 저장된 음성은 네트워크가 끊겨도
            재생됩니다.
          </p>
        </div>
      </div>

      {!isGemini ? (
        <p className="inline-message inline-message-info">
          현재 목소리는 모두 브라우저 음성이라 미리 준비가 필요 없습니다. Gemini
          음성을 선택하면 네트워크 없이 쓸 오디오를 준비할 수 있습니다.
        </p>
      ) : null}
      {browserCount > 0 && isGemini ? (
        <p className="inline-message inline-message-info">
          브라우저 음성 {browserCount}개는 기기에 설치된 음성을 쓰므로 준비하지
          않아도 됩니다.
        </p>
      ) : null}
      {isGemini && !hasKey ? (
        <p className="inline-message inline-message-error">
          Gemini API 키가 없습니다. 설정에서 키를 먼저 입력해 주세요.
        </p>
      ) : null}

      {status !== 'idle' ? (
        <div className="prep-progress" aria-live="polite">
          <div className="prep-progress-label">
            <span>{status === 'running' ? '준비 중' : '준비 완료'}</span>
            <span>
              {progress} / {total}
            </span>
          </div>
          <div className="progress-track prep-track">
            <span style={{ width: `${total ? (progress / total) * 100 : 0}%` }} />
          </div>
          {status === 'done' ? (
            <p className={`inline-message ${failures > 0 ? 'inline-message-error' : 'inline-message-success'}`}>
              {failures > 0
                ? `${total - failures}개 성공, ${failures}개 실패했습니다. 키와 무료 한도를 확인해 주세요.`
                : `${total}개 대사의 오디오를 모두 준비했습니다.`}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="prep-note">
          준비한 오디오는 이 브라우저의 IndexedDB에 저장됩니다. 브라우저 데이터를
          지우면 함께 삭제됩니다.
        </p>
      )}
    </Modal>
  );
}
