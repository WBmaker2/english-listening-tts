import { afterEach, describe, expect, it, vi } from 'vitest';
import { GeminiTtsEngine, GeminiTtsError } from './gemini';

afterEach(() => {
  vi.unstubAllGlobals();
});

const options = (signal = new AbortController().signal) => ({
  voiceId: 'gemini:Kore',
  rate: 0.9,
  volume: 1,
  signal,
});

describe('GeminiTtsEngine', () => {
  it('fails clearly when there is no API key', async () => {
    const engine = new GeminiTtsEngine(
      () => null,
      () => 'gemini-3.8-flash-lite-tts',
    );
    await expect(engine.speak('Hello.', options())).rejects.toMatchObject({
      code: 'NO_KEY',
    });
  });

  it('maps a 429 response to a friendly rate-limit error', async () => {
    vi.stubGlobal('indexedDB', undefined);
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      json: async () => ({}),
    });
    vi.stubGlobal('fetch', fetchMock);
    const engine = new GeminiTtsEngine(
      () => 'test-key',
      () => 'gemini-3.8-flash-lite-tts',
    );

    await expect(engine.speak('Hello.', options())).rejects.toMatchObject({
      code: 'RATE_LIMIT',
    });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(String(init.body)) as {
      model: string;
      generation_config: { speech_config: Array<{ voice: string }> };
    };
    expect(body.model).toBe('gemini-3.8-flash-lite-tts');
    expect(body.generation_config.speech_config[0]?.voice).toBe('Kore');
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe(
      'test-key',
    );
  });

  it('maps an invalid API key in a 400 body to AUTH', async () => {
    vi.stubGlobal('indexedDB', undefined);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        text: async () =>
          JSON.stringify({ error: { message: 'API key not valid. Please pass a valid API key.' } }),
        json: async () => ({}),
      }),
    );
    const engine = new GeminiTtsEngine(
      () => 'bad-key',
      () => 'gemini-3.8-flash-lite-tts',
    );
    await expect(engine.speak('Hello.', options())).rejects.toMatchObject({
      code: 'AUTH',
    });
  });

  it('maps a network failure to NETWORK', async () => {
    vi.stubGlobal('indexedDB', undefined);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const engine = new GeminiTtsEngine(
      () => 'test-key',
      () => 'gemini-3.8-flash-lite-tts',
    );
    await expect(engine.speak('Hello.', options())).rejects.toMatchObject({
      code: 'NETWORK',
    });
  });

  it('sends the request and plays a successful audio response', async () => {
    vi.stubGlobal('indexedDB', undefined);
    const audioBase64 = btoa('fake-wav-bytes');
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        steps: [
          {
            type: 'model_output',
            content: [{ type: 'audio', data: audioBase64 }],
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('URL', {
      createObjectURL: () => 'blob:test-audio',
      revokeObjectURL: () => undefined,
    });
    class FakeAudio {
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      playbackRate = 1;
      volume = 1;
      src: string;
      constructor(src: string) {
        this.src = src;
      }
      play() {
        window.setTimeout(() => this.onended?.(), 0);
        return Promise.resolve();
      }
      pause() {
        return undefined;
      }
    }
    vi.stubGlobal('Audio', FakeAudio);

    const engine = new GeminiTtsEngine(
      () => 'test-key',
      () => 'gemini-3.8-flash-lite-tts',
    );
    await engine.speak('Hello.', options());

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe(
      'test-key',
    );
  });

  it('exposes a Korean user message on the error object', async () => {
    vi.stubGlobal('indexedDB', undefined);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 403, json: async () => ({}) }),
    );
    const engine = new GeminiTtsEngine(
      () => 'test-key',
      () => 'gemini-3.8-flash-lite-tts',
    );
    try {
      await engine.speak('Hello.', options());
      throw new Error('should not reach');
    } catch (error) {
      expect(error).toBeInstanceOf(GeminiTtsError);
      expect((error as GeminiTtsError).userMessage).toContain('권한');
    }
  });
});
