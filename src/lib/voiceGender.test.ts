import { describe, expect, it } from 'vitest';
import { inferBrowserVoiceGender } from './voiceGender';

describe('browser voice gender', () => {
  it('recognizes common female and male voice names', () => {
    expect(inferBrowserVoiceGender('Microsoft Aria Online (Natural)')).toBe(
      'female',
    );
    expect(inferBrowserVoiceGender('Samantha')).toBe('female');
    expect(inferBrowserVoiceGender('Google UK English Female')).toBe('female');
    expect(inferBrowserVoiceGender('Microsoft Guy Online (Natural)')).toBe(
      'male',
    );
    expect(inferBrowserVoiceGender('Daniel')).toBe('male');
    expect(inferBrowserVoiceGender('Google UK English Male')).toBe('male');
  });

  it('leaves unknown voices unlabelled', () => {
    expect(inferBrowserVoiceGender('Some Unknown Voice')).toBeUndefined();
    expect(inferBrowserVoiceGender('')).toBeUndefined();
  });
});
