// Authoritative attack timing and the renderer use the same staggered turns.
export const SWING_MS = 2100;
export const SKILL_ODDS = 100;
export const swingAge = (slot, now) => (((now - slot * 457) % SWING_MS) + SWING_MS) % SWING_MS;
export const LOG_LIMIT = 65;

export const bossSkills = {
  sweep: 'We Must Pace the Frontier',
  drain: 'Machines of Loving Grace',
  meteor: 'A Country of Geniuses',
  smash: 'Scaling Laws',
  nova: 'Race to the Top',
};
export const isBossSkill = (type) => Object.hasOwn(bossSkills, type);

// A drain's value is the HP Dario recovered. Its loss is the damage inflicted.
// Only actual damage is eligible, never nominal area damage or a health gain.
export function skillDamage(event) {
  const damage = event.type === 'heroSkill' ? event.value : isBossSkill(event.type) ? event.loss : 0;
  return Number.isSafeInteger(damage) && damage > 0 ? damage : 0;
}
export function skillEntry(event) {
  const damage = skillDamage(event);
  if (!damage) return null;
  const { id, at, type, who, name, sprite, skillName, hits } = event;
  return { id, at, type, who, name, sprite, skillName, hits, damage };
}
