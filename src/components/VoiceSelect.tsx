import { useEffect, useMemo, useState } from 'react';
import type { TtsVoice } from '../tts';
import { buildVoiceCatalog } from '../lib/voiceCatalog';

type VoiceSelectProps = {
  voices: TtsVoice[];
  value: string;
  onChange: (voiceId: string) => void;
  disabled?: boolean;
  variant?: 'editor' | 'player';
  ariaLabel?: string;
  placeholder?: string;
};

function genderLabel(voice: TtsVoice): string | null {
  if (voice.gender === 'male') return '남성';
  if (voice.gender === 'female') return '여성';
  return null;
}

function optionLabel(voice: TtsVoice): string {
  const gender = genderLabel(voice);
  if (voice.engine === 'gemini') {
    return `${voice.name} · Gemini · ${gender ? `${gender} · ` : ''}${
      voice.description ?? '영어'
    }`;
  }
  return `${voice.name} · 브라우저 · ${voice.lang}${gender ? ` · ${gender}` : ''}${
    voice.natural ? ' · 자연 음성' : ''
  }`;
}

function fallbackLabel(value: string): string {
  if (value.startsWith('gemini:')) {
    return `Gemini ${value.slice(7)} (키 필요)`;
  }
  if (value === 'browser:default') return '브라우저 기본 음성';
  return '현재 선택한 음성';
}

export function VoiceSelect({
  voices,
  value,
  onChange,
  disabled = false,
  variant = 'editor',
  ariaLabel = '목소리 선택',
  placeholder = '목소리를 선택하세요',
}: VoiceSelectProps) {
  const catalog = useMemo(() => buildVoiceCatalog(voices), [voices]);
  const [showAll, setShowAll] = useState(false);
  const currentInRecommended = catalog.recommended.some(
    (voice) => voice.id === value,
  );
  const currentInOthers = catalog.others.some((voice) => voice.id === value);
  const currentInList = currentInRecommended || currentInOthers;

  useEffect(() => {
    if (
      value &&
      value !== 'browser:default' &&
      voices.length > 0 &&
      !currentInRecommended
    ) {
      setShowAll(true);
    }
  }, [value, currentInRecommended, voices.length]);

  const browserOthers = catalog.others.filter(
    (voice) => voice.engine === 'browser',
  );
  const geminiOthers = catalog.others.filter(
    (voice) => voice.engine === 'gemini',
  );

  return (
    <div className={`voice-select voice-select-${variant}`}>
      <select
        className={variant === 'editor' ? 'input' : 'player-voice-select'}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        aria-label={ariaLabel}
      >
        {!value ? (
          <option value="" disabled>
            {placeholder}
          </option>
        ) : null}
        {!currentInList && value ? (
          <option value={value}>{fallbackLabel(value)}</option>
        ) : null}
        <optgroup label="추천 목소리">
          {catalog.recommended.map((voice) => (
            <option key={voice.id} value={voice.id}>
              {optionLabel(voice)}
            </option>
          ))}
        </optgroup>
        {showAll && browserOthers.length > 0 ? (
          <optgroup label={`브라우저 음성 전체 (${browserOthers.length})`}>
            {browserOthers.map((voice) => (
              <option key={voice.id} value={voice.id}>
                {optionLabel(voice)}
              </option>
            ))}
          </optgroup>
        ) : null}
        {showAll && geminiOthers.length > 0 ? (
          <optgroup label={`Gemini 음성 전체 (${geminiOthers.length})`}>
            {geminiOthers.map((voice) => (
              <option key={voice.id} value={voice.id}>
                {optionLabel(voice)}
              </option>
            ))}
          </optgroup>
        ) : null}
      </select>
      {catalog.others.length > 0 ? (
        <button
          type="button"
          className="voice-more-button"
          onClick={() => setShowAll((previous) => !previous)}
          aria-expanded={showAll}
          disabled={showAll && !currentInRecommended}
          title={
            showAll && !currentInRecommended
              ? '현재 선택한 음성은 전체 목록에 있습니다. 추천 음성을 고르면 접을 수 있습니다.'
              : undefined
          }
        >
          {showAll
            ? currentInRecommended
              ? '추천 목소리만 보기'
              : '전체 목록 표시 중'
            : `더 많은 목소리 (${catalog.others.length})`}
        </button>
      ) : null}
    </div>
  );
}
