// Use the same validation for the server, the login dialog and profile edits.
export const NAME_LIMIT = 12;
export function heroName(input) {
  if (typeof input !== 'string' || input.length > 96) return null;
  const value = input.normalize('NFC').trim().replace(/ +/g, ' ');
  if (!value || Array.from(value).length > NAME_LIMIT) return null;
  if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} _·-]*$/u.test(value) || /\p{Default_Ignorable_Code_Point}/u.test(value))
    return null;
  return value;
}

export const SKILL_LIMIT = 20;
export function skillName(input) {
  if (typeof input !== 'string' || input.length > 128) return null;
  const value = input.normalize('NFC').trim().replace(/ +/g, ' ');
  // An empty name resets the hero's localized class skill.
  if (!value) return '';
  if (Array.from(value).length > SKILL_LIMIT || /\p{Default_Ignorable_Code_Point}/u.test(value)) return null;
  return /^[\p{L}\p{N}][\p{L}\p{M}\p{N} _·・'’!?！？～-]*$/u.test(value) ? value : null;
}
