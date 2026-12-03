/**
 * The dates of the fields that are written by keyboard (a desktop browser)
 *
 * While a year is typed, a date field gives a value at every digit ("0002-03-31", "0020-03-31", "0202-03-31", then
 * "2026-03-31"), and without a limit on the year it takes up to six digits. So every date field of the app has the
 * same limits (the years 2000 to 2099, which stops the year at four digits), and a date counts only when its year is
 * complete: the intermediate values are not asked to the server and are not sent.
 */

export const ANNO_MIN = 2000;
export const ANNO_MAX = 2099;

export const DATA_MIN = `${ANNO_MIN}-01-01`;
export const DATA_MAX = `${ANNO_MAX}-12-31`;
export const DATAORA_MIN = `${DATA_MIN}T00:00`;
export const DATAORA_MAX = `${DATA_MAX}T23:59`;

export const ANNO_NON_VALIDO = `Controlla l'anno: da ${ANNO_MIN} a ${ANNO_MAX}`;

/**
 * The value that a date-time field shows for a date of the server: the local date and time, to the minute
 * @param {string|null} [iso] - A date as the server gives it ("2026-12-01T09:00:00.000Z")
 * @returns {string} "2026-12-01T10:00" (local time), or an empty text if there is no date
 */
export function isoALocale(iso) {
  if (!iso) return "";
  const data = new Date(iso);
  const due = (n) => String(n).padStart(2, "0");
  return `${data.getFullYear()}-${due(data.getMonth() + 1)}-${due(data.getDate())}T${due(data.getHours())}:${due(data.getMinutes())}`;
}

/**
 * Whether the value of a date field (or date and time) has a complete year of the years of the app
 * @param {string} [testo] - "2026-03-31" or "2026-03-31T10:00"
 * @returns {boolean} True if the year is four digits between ANNO_MIN and ANNO_MAX
 */
export function annoValido(testo) {
  const anno = /^(\d{4})-\d{2}-\d{2}/.exec(testo ?? "");
  return Boolean(anno) && Number(anno[1]) >= ANNO_MIN && Number(anno[1]) <= ANNO_MAX;
}
