import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { VoiceSelect } from './VoiceSelect';
import type { TtsVoice } from '../tts';

const voices: TtsVoice[] = [
  {
    id: 'browser:aria',
    engine: 'browser',
    name: 'Microsoft Aria Online (Natural)',
    lang: 'en-US',
    natural: true,
  },
  {
    id: 'browser:samantha',
    engine: 'browser',
    name: 'Samantha',
    lang: 'en-US',
  },
  {
    id: 'browser:fred',
    engine: 'browser',
    name: 'Fred',
    lang: 'en-US',
  },
  {
    id: 'gemini:Kore',
    engine: 'gemini',
    name: 'Kore',
    lang: 'en-US',
    natural: true,
  },
];

describe('VoiceSelect', () => {
  it('shows recommended voices first and reveals the rest on demand', async () => {
    const user = userEvent.setup();
    render(
      <VoiceSelect
        voices={voices}
        value="browser:aria"
        onChange={() => undefined}
      />,
    );

    expect(screen.queryByRole('option', { name: /Fred/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /더 많은 목소리/ }));
    expect(screen.getByRole('option', { name: /Fred/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /추천 목소리만 보기/ })).toBeInTheDocument();
  });

  it('calls onChange with the selected voice', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<VoiceSelect voices={voices} value="browser:aria" onChange={onChange} />);
    await user.selectOptions(screen.getByLabelText('목소리 선택'), 'gemini:Kore');
    expect(onChange).toHaveBeenCalledWith('gemini:Kore');
  });
});
