import type { SpeakOptions, TtsEngine, TtsVoice } from './types';
import { splitForSpeech } from '../lib/utils';
import { inferBrowserVoiceGender } from '../lib/voiceGender';

const ABORT_ERROR = () =>
  new DOMException('재생이 취소되었습니다.', 'AbortError');

function getSynth(): SpeechSynthesis | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return null;
  }
  return window.speechSynthesis;
}

function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  const synth = getSynth();
  if (!synth) return Promise.resolve([]);
  const current = synth.getVoices();
  if (current.length > 0) return Promise.resolve(current);

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      synth.removeEventListener('voiceschanged', finish);
      resolve(synth.getVoices());
    };
    synth.addEventListener('voiceschanged', finish);
    window.setTimeout(finish, 1500);
  });
}

function isNaturalVoice(name: string): boolean {
  return /natural|premium|enhanced|neural/i.test(name);
}

export class BrowserTtsEngine implements TtsEngine {
  readonly id = 'browser' as const;
  private token = 0;
  private utterances: SpeechSynthesisUtterance[] = [];
  private pendingReject: ((reason?: unknown) => void) | null = null;

  async listVoices(): Promise<TtsVoice[]> {
    const voices = (await loadVoices()).filter((voice) =>
      voice.lang.toLowerCase().startsWith('en'),
    );
    const mapped = voices
      .map<TtsVoice>((voice) => ({
        id: `browser:${voice.voiceURI || `${voice.name}-${voice.lang}`}`,
        engine: 'browser',
        name: voice.name,
        lang: voice.lang,
        gender: inferBrowserVoiceGender(voice.name),
        natural: isNaturalVoice(voice.name),
      }))
      .sort((a, b) => {
        if (a.natural !== b.natural) return a.natural ? -1 : 1;
        return a.name.localeCompare(b.name);
      });

    if (mapped.length > 0) return mapped;
    return [
      {
        id: 'browser:default',
        engine: 'browser',
        name: '브라우저 기본 음성',
        lang: 'en-US',
        natural: false,
        description: '기기에 설정된 기본 영어 음성',
      },
    ];
  }

  async speak(text: string, options: SpeakOptions): Promise<void> {
    const synth = getSynth();
    if (!synth) {
      throw new Error('이 브라우저에서는 음성 재생을 지원하지 않습니다.');
    }
    if (options.signal.aborted) throw ABORT_ERROR();

    this.cancel();
    const token = this.token;
    const chunks = splitForSpeech(text);
    if (chunks.length === 0) return;

    const voiceUri = options.voiceId.startsWith('browser:')
      ? options.voiceId.slice('browser:'.length)
      : '';
    const voices = synth.getVoices();
    const selected =
      voiceUri && voiceUri !== 'default'
        ? voices.find(
            (voice) =>
              voice.voiceURI === voiceUri ||
              `${voice.name}-${voice.lang}` === voiceUri,
          )
        : undefined;
    const englishVoice =
      selected ??
      voices.find((voice) => voice.lang.toLowerCase().startsWith('en'));

    return new Promise<void>((resolve, reject) => {
      let index = 0;
      let finished = false;

      const cleanup = () => {
        options.signal.removeEventListener('abort', onAbort);
        this.pendingReject = null;
        this.utterances = [];
      };

      const fail = (error: unknown) => {
        if (finished) return;
        finished = true;
        cleanup();
        reject(error);
      };

      const finish = () => {
        if (finished) return;
        finished = true;
        cleanup();
        resolve();
      };

      const onAbort = () => {
        this.cancel();
        fail(ABORT_ERROR());
      };
      options.signal.addEventListener('abort', onAbort, { once: true });

      this.pendingReject = fail;

      const speakNext = () => {
        if (finished) return;
        if (token !== this.token) {
          fail(ABORT_ERROR());
          return;
        }
        const chunk = chunks[index];
        if (!chunk) {
          finish();
          return;
        }
        index += 1;

        const utterance = new SpeechSynthesisUtterance(chunk);
        utterance.lang = englishVoice?.lang ?? 'en-US';
        if (englishVoice && voiceUri !== 'default') {
          utterance.voice = englishVoice;
        }
        utterance.rate = options.rate;
        utterance.volume = options.volume;
        utterance.pitch = 1;

        utterance.onend = () => {
          if (token !== this.token) {
            fail(ABORT_ERROR());
            return;
          }
          speakNext();
        };
        utterance.onerror = (event) => {
          if (token !== this.token || event.error === 'canceled') {
            fail(ABORT_ERROR());
            return;
          }
          fail(
            new Error(
              event.error === 'not-allowed'
                ? '브라우저가 음성 재생을 막았습니다. 화면을 한 번 클릭한 뒤 다시 시도해 주세요.'
                : `음성 재생 중 오류가 발생했습니다. (${event.error})`,
            ),
          );
        };

        this.utterances.push(utterance);
        try {
          if (synth.paused) synth.resume();
          synth.speak(utterance);
        } catch (error) {
          fail(error);
        }
      };

      speakNext();
    });
  }

  pause(): void {
    getSynth()?.pause();
  }

  resume(): void {
    getSynth()?.resume();
  }

  cancel(): void {
    this.token += 1;
    const synth = getSynth();
    if (synth) {
      synth.cancel();
      if (synth.paused) synth.resume();
    }
    this.pendingReject?.(ABORT_ERROR());
    this.pendingReject = null;
    this.utterances = [];
  }

  async prefetch(): Promise<void> {
    // 브라우저 음성은 미리 생성할 필요가 없다.
  }
}
