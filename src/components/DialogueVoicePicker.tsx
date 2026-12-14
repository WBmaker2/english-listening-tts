import { useEffect, useMemo, useRef, useState } from 'react';
import type { Speaker } from '../types';
import type { TtsVoice } from '../tts';
import { VoiceSelect } from './VoiceSelect';

type DialogueVoicePickerProps = {
  voices: TtsVoice[];
  gender: Speaker;
  value: string | null;
  onChange: (voiceId: string) => void;
  label: string;
  disabled?: boolean;
  variant?: 'editor' | 'player';
};

export function DialogueVoicePicker({
  voices,
  gender,
  value,
  onChange,
  label,
  disabled = false,
  variant = 'editor',
}: DialogueVoicePickerProps) {
  const genderLabel = gender === 'male' ? '남성' : '여성';
  const hasGender = voices.some((voice) => voice.gender === gender);
  const [showAll, setShowAll] = useState(!hasGender);
  const initialized = useRef(false);

  useEffect(() => {
    if (!hasGender) {
      setShowAll(true);
      return;
    }
    if (!initialized.current) {
      initialized.current = true;
      setShowAll(false);
    }
  }, [hasGender]);

  const matching = useMemo(
    () =>
      voices.filter(
        (voice) => voice.gender === gender || voice.id === value,
      ),
    [gender, value, voices],
  );
  const list = showAll ? voices : matching;

  return (
    <div className="dialogue-voice-picker">
      <span className="field-label">
        {label}
        <span className={`dialogue-role-chip dialogue-role-${gender}`}>
          {genderLabel}
        </span>
      </span>
      <VoiceSelect
        voices={list}
        value={value ?? ''}
        onChange={onChange}
        disabled={disabled}
        variant={variant}
        ariaLabel={`${label} 선택`}
        placeholder={`${genderLabel} 역할 목소리 선택`}
      />
      {!hasGender ? (
        <span className="field-hint">
          {genderLabel}으로 분류된 음성이 없습니다. 전체 목록에서 직접 골라 주세요.
        </span>
      ) : null}
      <button
        type="button"
        className="inline-link dialogue-voice-more"
        onClick={() => setShowAll((previous) => !previous)}
      >
        {showAll ? '성별에 맞는 음성만 보기' : '성별 미확인 음성도 보기'}
      </button>
    </div>
  );
}
