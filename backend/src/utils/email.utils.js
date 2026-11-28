/**
 * E-mail Utility Functions
 */

/**
 * Hide an address: the first letter, three asterisks and the domain. The admin sees whether a user has an
 * address and which provider it is with, never the address.
 * @param {string|null|undefined} address - E-mail address
 * @returns {string|null} The masked address, null for no address, "***" for something that is not an address
 */
export function maskEmail(address) {
  if (address === null || address === undefined) {
    return null;
  }
  const at = String(address).lastIndexOf("@");
  if (at < 1) {
    return "***";
  }
  return `${String(address)[0]}***${String(address).slice(at)}`;
}
