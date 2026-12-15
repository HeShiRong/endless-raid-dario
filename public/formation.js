// The server and each renderer agree on the sector a fighter occupies.
export const guardSlots = [2, 0, 4, 6, 9, 10, 3, 1, 5, 7, 8, 11];
export const areaSkills = ['sweep', 'nova', 'meteor'];
export function formationAngle(slot, time) {
  const seed = slot * 1.9471;
  return (
    ((time % 47000) / 47000) * Math.PI * 2 +
    (slot < 12 ? (slot * Math.PI) / 6 : Math.PI * 0.57 + (slot - 12) * 2.39996) +
    Math.sin(time * 0.00095 + seed) * 0.136 +
    Math.sin(time * 0.00049 + seed * 0.32) * 0.094
  );
}
export function inSector(slot, time, direction, halfWidth) {
  return Math.cos(formationAngle(slot, time) - direction) >= Math.cos(halfWidth) - 1e-9;
}
