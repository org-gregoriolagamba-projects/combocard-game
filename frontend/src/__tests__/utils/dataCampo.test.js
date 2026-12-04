import { annoValido, isoALocale, DATA_MIN, DATA_MAX, DATAORA_MIN, DATAORA_MAX } from '../../utils/dataCampo';

describe('isoALocale: the value that a date-time field shows, from a date of the server', () => {
  test('is the local date and time, to the minute, as the field wants it', () => {
    const date = new Date(2026, 11, 1, 10, 5, 30);

    expect(isoALocale(date.toISOString())).toBe('2026-12-01T10:05');
  });

  test('no date gives an empty field', () => {
    expect(isoALocale(null)).toBe('');
    expect(isoALocale(undefined)).toBe('');
    expect(isoALocale('')).toBe('');
  });
});

describe('annoValido: a date written by keyboard counts only when the year is complete', () => {
  test('the values a date field gives while the year is being typed do not count', () => {
    for (const intermedio of ['0002-03-31', '0020-03-31', '0202-03-31', '0002-01-01T10:00']) {
      expect(annoValido(intermedio)).toBe(false);
    }
  });

  test('a complete year of the years the app works with counts, for a date and for a date with time', () => {
    expect(annoValido('2026-03-31')).toBe(true);
    expect(annoValido('2000-01-01')).toBe(true);
    expect(annoValido('2099-12-31T23:59')).toBe(true);
  });

  test('a year far in the future or a text that is not a date does not count', () => {
    expect(annoValido('202610-06-01')).toBe(false);
    expect(annoValido('2100-01-01')).toBe(false);
    expect(annoValido('')).toBe(false);
    expect(annoValido(undefined)).toBe(false);
    expect(annoValido('ciao')).toBe(false);
  });

  test('the limits given to the fields are the same years: four digits, from 2000 to 2099', () => {
    expect([DATA_MIN, DATA_MAX]).toEqual(['2000-01-01', '2099-12-31']);
    expect([DATAORA_MIN, DATAORA_MAX]).toEqual(['2000-01-01T00:00', '2099-12-31T23:59']);
  });
});
