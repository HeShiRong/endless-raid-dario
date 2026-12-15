import { icon } from './icons.js';
import { t, displayName, playerSkill, spell } from './locale.js';
import { isBossSkill } from './skills.js';
export const fmt = (n) => n?.toLocaleString('en-US');
export const skillArt = ['bolt', 'fire', 'star', 'sword'];
export const escapeHTML = (str) =>
  String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
const clock = (n) => new Date(n).toTimeString().slice(0, 8);

export function logHTML(entries, me, detail = false) {
  return entries
    .filter((e) => (e.type === 'heroSkill' || isBossSkill(e.type)) && e.damage > 0)
    .map((e) => {
      const boss = isBossSkill(e.type);
      const who = boss ? 'Dario' : escapeHTML(e.name);
      const name = escapeHTML(boss ? spell(e.type) : playerSkill(e));
      const art = boss ? 'demon' : 'star';
      const amount = fmt(e.damage);
      const target = !boss
        ? 'Dario'
        : e.hits
          ? t(`${fmt(e.hits)} 個目標`, `${fmt(e.hits)} targets`)
          : escapeHTML(displayName(e));
      const title = t(
        `${who} 施放「${name}」，對 ${target} 造成 ${amount} 傷害`,
        `${who} used ${name} on ${target} for ${amount} damage`,
      );
      return `<li class="event hit" data-kind="${boss ? 'boss' : 'player'}" title="${title}" aria-label="${title}">
        <time>${clock(e.at)}</time><i>${icon(art)}</i>
        <strong class="${boss ? 'enemy' : e.who === me ? 'us' : ''}">${who}</strong>
        <span class="hit-name">${name}${detail ? `<small> → ${target}</small>` : ''}</span>
        <b class="hit-damage">−${amount}</b>
      </li>`;
    })
    .join('');
}
export function emptyLog() {
  return `<li class="log-wait"><i>${icon('bolt')}</i><span>${t('等待技能命中', 'Waiting for a skill hit')}</span>
  <small>${t('只記錄玩家與 Dario 的技能傷害', 'Only player and Dario skill damage appears here')}</small></li>`;
}
