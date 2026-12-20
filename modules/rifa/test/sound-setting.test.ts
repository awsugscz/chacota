import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const browser = (localStorage: Pick<Storage, 'getItem' | 'setItem'>) => ({ localStorage, addEventListener() {}, removeEventListener() {} });
const load = () => import('../src/web/sound-setting');

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllGlobals());

describe('sound setting', () => {
  it('starts on and remembers the choice in localStorage', async () => {
    const data = new Map<string, string>();
    vi.stubGlobal('window', browser({ getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) }));
    const { soundOn, setSoundOn } = await load();
    expect(soundOn()).toBe(true);
    setSoundOn(false);
    expect(soundOn()).toBe(false);
    expect(data.get('chacota.rifa.sound')).toBe('off');
    setSoundOn(true);
    expect(soundOn()).toBe(true);
  });

  it('still mutes this screen when the browser blocks storage', async () => {
    const blocked = () => {
      throw new Error('SecurityError');
    };
    vi.stubGlobal('window', browser({ getItem: blocked, setItem: blocked }));
    const { soundOn, setSoundOn } = await load();
    expect(soundOn()).toBe(true);
    setSoundOn(false);
    expect(soundOn()).toBe(false);
  });

  it('still mutes this screen when storage reads but cannot save', async () => {
    vi.stubGlobal(
      'window',
      browser({
        getItem: () => null,
        setItem: () => {
          throw new Error('QuotaExceededError');
        },
      }),
    );
    const { soundOn, setSoundOn } = await load();
    setSoundOn(false);
    expect(soundOn()).toBe(false);
  });
});
