import { t, skill, rules, phaseLabel, spell } from './locale.js';
import { fmt, skillArt } from './journal.js';
import { icon } from './icons.js';
import { NAME_LIMIT, SKILL_LIMIT } from './names.js';

const nameField = (optional) => `
  <label class="name-label" for="hero-name">${t('勇者名稱', 'Hero name')} <small id="name-length">0 / ${NAME_LIMIT}</small></label>
  <input id="hero-name" type="text" spellcheck="false" autocomplete="off" aria-describedby="name-error" placeholder="${optional ? t('留空則自動取名', 'Leave blank for a random name') : t('輸入新名字', 'Choose a new name')}">
  <p class="foot" id="name-error" role="alert">${t('名字會顯示在戰場和戰報中。', 'Your name is visible on the field and in the battle log.')}</p>`;

const skillField = (optional) => `
  <label class="name-label skill-label" for="skill-name"><i>${icon('star')}</i>${t('專屬技能名稱', 'Skill name')} <small id="skill-length">0 / ${SKILL_LIMIT}</small></label>
  <input id="skill-name" spellcheck="false" autocomplete="off" aria-describedby="skill-error" placeholder="${optional ? t('留空使用原名或職業預設名', 'Keep current or class default') : ''}">
  <p class="foot" id="skill-error" role="alert">${t('每次攻擊有 1% 機率施放，技能名會公開顯示。', '1% chance per attack. Skill names are public.')}</p>`;
function spellbook() {
  const moves = [
    ['sweep', t('掌握前沿步調 · 扇形橫掃', 'Sweeps a wide arc')],
    ['drain', t('慈愛的機器 · 吸取生命', 'Drains life from one hero')],
    ['meteor', t('天才之國 · 多點隕石', 'Calls down a meteor shower')],
    ['smash', t('規模法則 · 單體重擊', 'Crushes one target')],
    ['nova', t('向上競逐 · 全場震波', 'Sends a shockwave across the field')],
  ];
  return `<section class="spellbook"><h3><i>${icon('demon')}</i>${t('Dario 的招式', 'Dario’s moves')}</h3>
    <dl>${moves.map(([id, desc]) => `<div><dt>${spell(id)}</dt><dd>${desc}</dd></div>`).join('')}</dl>
    <p class="foot">${t('招式名取材自 Dario 的文章與遊戲改寫。', 'Move names draw on Dario’s essays and include fictional adaptations.')}</p></section>`;
}
export function dialogContent(kind, world) {
  const count = world.heroes.length;
  if (kind === 'guide')
    return `<div class="rules">${rules()
      .map(([img, title, desc]) => `<div><i>${icon(img)}</i><div><h3>${title}</h3><p>${desc}</p></div></div>`)
      .join('')}</div>${spellbook()}`;
  if (kind === 'skills') {
    const more = fmt(world.next[0].target - count);
    return `<p>${world.downUntil ? t('停戰期間暫停合擊。', 'Team attacks pause between battles.') : t(`目前 <strong>${fmt(count)} 人</strong> 參戰，再集結 <strong>${more} 人</strong> 就能發動合擊。`, `<strong>${fmt(count)} heroes</strong> in the party. <strong>${more}</strong> more for a team attack.`)}</p>
      <ol class="targets">${world.next.map((m, i) => `<li><i>${icon(skillArt[m.skill])}</i>${skill(m.skill)}<span>${i ? '' : t('下次合擊　', 'Next · ')}${fmt(m.target)}${t(' 人', ' heroes')}</span></li>`).join('')}</ol>
      <p>${t(`Dario 已累積 <strong>${fmt(world.wounds)} 次</strong> 創傷。`, `Dario has taken <strong>${fmt(world.wounds)}</strong> critical hits.`)}</p>
      <p class="foot">${rules()[1][2]} ${t('擊敗魔王只計入在線且存活的玩家。', 'Only living players count for the final blow.')}</p>`;
  }
  if (kind === 'goal') {
    const remaining = fmt(Math.max(0, world.goal - world.active));
    return `<div class="raid-summary"><span>${t('第 ' + fmt(world.round) + ' 輪', 'Round ' + fmt(world.round))} · ${phaseLabel(world.phase)}</span>
      <strong>${fmt(world.active)} / ${fmt(world.goal)}</strong>
      <p>${world.downUntil ? t('已擊敗 Dario！', 'Dario defeated!') : t(`再集結 ${remaining} 位存活玩家就能使出最後一擊。`, `${remaining} more living players needed for the final blow.`)}</p></div>
      <div class="rules">${[3, 2]
        .map((idx) => {
          const [img, heading, desc] = rules()[idx];
          return `<div><i>${icon(img)}</i><div><h3>${heading}</h3><p>${desc}</p></div></div>`;
        })
        .join('')}</div>`;
  }
  if (kind === 'join') {
    const preview = `<div class="preview" aria-hidden="true">${[5, 0, 3].map((n) => `<canvas width="56" height="56" data-sprite="${n}"></canvas>`).join('')}</div>`;
    if (!world.signedIn)
      return (
        preview +
        `<p>${t('用 ChatGPT 帳號召喚一位勇者，和所有在線玩家一起討伐 Dario。', 'Sign in to summon your hero and fight Dario alongside everyone online.')}</p>
      <a class="primary" id="sign-in" href="/signin-with-chatgpt?return_to=%2F%3Fenter%3D1" target="_top"><img src="/art/openai.svg" width="22" height="22" alt="">${t('使用 ChatGPT 登入', 'Sign in with ChatGPT')}</a>
      <p class="foot">${t('每個帳號限一位勇者。遊戲只會公開你設定的勇者名稱、技能名和戰鬥資訊。', 'One hero per account. Only your hero name, skill name and battle activity are public.')}</p>`
      );
    return (
      preview +
      `<form id="join-form">${nameField(true)}${skillField(true)}
       <button type="submit" class="primary" value="join"><i>${icon('sword')}</i>${t('召喚勇者', 'Summon my hero')}</button>
       <p class="foot">${t('帳號會保留勇者和復活倒數。請勿在公開名稱中填寫私人資訊。', 'Your hero and revival timer are saved. Keep personal details out of public names.')}</p></form>`
    );
  }
  if (kind === 'rename')
    return `<form id="rename-form">${nameField(false)}${skillField(false)}<div class="skill-preview"><small>${t('特效預覽', 'Preview')}</small><canvas id="skill-preview" width="700" height="144" aria-hidden="true"></canvas></div><button type="submit" class="primary" value="rename">${t('儲存變更', 'Save changes')}</button></form>`;
  if (kind === 'log')
    return `<div class="filters">
      <button data-filter="all">${t('全部', 'All')}</button><button data-filter="player">${t('勇者', 'Heroes')}</button><button data-filter="boss">Dario</button>
      <button id="refresh">${t('更新戰報', 'Refresh')}</button></div>
      <ol class="events" id="history"></ol><p class="foot">${t('保留最近 65 筆技能傷害，範圍技顯示總傷害。', 'Last 65 skill hits. Area damage is summed across all targets.')}</p>`;
  if (kind === 'logout')
    return `<p>${t('確定要登出嗎？勇者會離開戰場，重新登入就會回來。復活倒數照常。', 'Sign out and leave the field? Your hero returns when you sign in. Revival timers keep running.')}</p>
    <button class="secondary" data-action="logout">${t('確認登出', 'Sign out')}</button>`;
  if (kind === 'revive')
    return `<p>${t('你的勇者已陣亡，再過 <b class="countdown"></b> 就能重返戰場。離線不會重置倒數。', 'Your hero fell in battle and will return in <b class="countdown"></b>. Going offline won’t reset the timer.')}</p>`;
}
