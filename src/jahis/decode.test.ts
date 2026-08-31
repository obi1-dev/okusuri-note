import { describe, expect, it } from 'vitest';
import Encoding from 'encoding-japanese';
import { decodeShiftJisBytes } from './decode';

describe('decodeShiftJisBytes', () => {
  it('decodes Shift_JIS bytes back to the original Unicode string', () => {
    const original = 'ノルバスク錠２．５ｍｇ';
    const sjisArray = Encoding.convert(original, { to: 'SJIS', from: 'UNICODE', type: 'array' });
    const bytes = Uint8Array.from(sjisArray);

    expect(decodeShiftJisBytes(bytes)).toBe(original);
  });
});
