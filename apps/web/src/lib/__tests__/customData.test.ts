import {describe, expect, it} from 'vitest';

import {customDataChanges, parseCustomValue} from '../customData';

describe('customDataChanges', () => {
  const saved = {plan: 'pro', seats: 3, tags: ['a', 'b'], city: 'Ghent'};

  it('sends nothing when nothing changed, whatever the order of the fields', () => {
    expect(customDataChanges(saved, {city: 'Ghent', tags: ['a', 'b'], seats: 3, plan: 'pro'})).toEqual({});
  });

  it('sends only the fields that were added or changed', () => {
    expect(customDataChanges(saved, {...saved, plan: 'free', country: 'BE'})).toEqual({plan: 'free', country: 'BE'});
  });

  // The API merges, so a field that is left out would stay
  it('removes a deleted or emptied field with null', () => {
    expect(customDataChanges(saved, {plan: 'pro', seats: 3, tags: ['a', 'b']})).toEqual({city: null});
    expect(customDataChanges(saved, {...saved, city: ''})).toEqual({city: null});
  });
});

describe('parseCustomValue', () => {
  it.each([
    ['true', true],
    ['false', false],
    ['3.5', 3.5],
    ['0', 0],
    ['pro', 'pro'],
    ['', ''],
    ['  ', '  '],
    ['2026-01-01', '2026-01-01'],
  ])('reads %j as %j', (text, value) => {
    expect(parseCustomValue(text)).toBe(value);
  });
});
