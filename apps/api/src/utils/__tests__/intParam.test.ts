import {describe, expect, it} from 'vitest';

import {parseIntParam} from '../intParam.js';

describe('parseIntParam', () => {
  it.each([undefined, '', 'abc', '0'])('falls back to the default for %j', raw => {
    expect(parseIntParam(raw, {default: 20, max: 100})).toBe(20);
  });

  it('raises negative values to 1', () => {
    expect(parseIntParam('-5', {default: 20, max: 100})).toBe(1);
  });

  it('keeps values in range and lowers values above the maximum', () => {
    expect(parseIntParam('100', {default: 20, max: 100})).toBe(100);
    expect(parseIntParam('101', {default: 20, max: 100})).toBe(100);
  });

  it('has no upper limit without a maximum', () => {
    expect(parseIntParam('5000', {default: 1})).toBe(5000);
  });
});
