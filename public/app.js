import { icon, paintIcons } from './icons.js';
import { ready, portrait, sprite } from './characters.js';
import { Stage } from './stage.js';
import { toggle, cue } from './audio.js';
import {
  t,
  english,
  switchLanguage,
  job,
  gender,
  skill,
  phaseLabel,
  mood,
  spell,
  titles,
  nameError,
  playerSkill,
  skillError,
} from './locale.js';
import { fmt, skillArt, escapeHTML, logHTML, emptyLog } from './journal.js';
import { dialogContent } from './dialogs.js';
import { heroName, NAME_LIMIT, skillName, SKILL_LIMIT } from './names.js';
import { LOG_LIMIT, isBossSkill } from './skills.js';
import { previewSkill } from './skill-effects.js';

const $ = (selector) => document.querySelector(selector);
const tab = Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) =>
  v.toString(16).padStart(2, '0'),
).join('');
const player = $('#player'),
  modal = $('#modal'),
  contents = $('#content'),
  notice = $('#notice');
const world = { heroes: [], log: [], skillLog: [], time: 0, next: [], me: null, serial: 0 };
const roster = new Map();
const mine = () => roster.get(world.me);
let renderedHero,
  noticeTimer,
  effectTimer,
  mode = '',
  lastSuccess = 0;
let lastLog = -1,
  offset = 0,
  logFilter = 'all',
  logSnapshot = [],
  sound = false;
paintIcons();
const spectator = player.innerHTML;
const stage = new Stage($('#world'));
document.fonts.ready.then(() => stage.resize());

function say(msg, delay = 2700) {
  clearTimeout(noticeTimer);
  notice.textContent = msg;
  notice.classList.add('visible');
  noticeTimer = setTimeout(() => notice.classList.remove('visible'), delay);
}
function showPower(e) {
  const el = $('#effect');
  clearTimeout(effectTimer);
  if (world.downUntil || stage.focus) {
    el.classList.remove('visible');
    return;
  }
  const team = e.type === 'critical',
    rise = e.type === 'rise';
  const art = team
    ? skillArt[e.skill]
    : rise
      ? 'demon'
      : e.type === 'nova'
        ? 'bolt'
        : e.type === 'drain'
          ? 'heart'
          : 'fire';
  const text = team
    ? t(`${fmt(e.target)} 人合擊・${skill(e.skill)}`, `${fmt(e.target)} heroes · ${skill(e.skill)}`)
    : rise
      ? e.phase === 2
        ? t('狂暴復活', 'Dario returns!')
        : t('新一輪討伐', 'New round')
      : spell(e.type);
  const damage = isBossSkill(e.type) && e.loss ? `<b>−${fmt(e.loss)}</b>` : '';
  el.innerHTML = `<i>${icon(art)}</i><span>${text}</span>${damage}`;
  el.classList.toggle('danger', !team);
  el.classList.add('visible');
  effectTimer = setTimeout(() => el.classList.remove('visible'), team ? 2050 : 1400);
}
function status(good) {
  const live = $('#status');
  live.classList.toggle('off', !good);
  live.title = good ? t('即時連線中', 'Connected') : t('正在重新連線', 'Reconnecting');
  live.lastElementChild.textContent = good ? 'LIVE' : '...';
}
function translate(root = document) {
  for (const el of root.querySelectorAll('[data-en]')) {
    el.dataset.zh ??= el.textContent;
    el.textContent = t(el.dataset.zh, el.dataset.en);
  }
  const aria = {
    '#language': t('Switch to English', '切換為繁體中文'),
    nav: t('戰場工具', 'Battle controls'),
    '.guide-btn': titles().guide[1],
    '#arena': t('即時戰場', 'Live battlefield'),
    '#world': t('Dario 與勇者們的即時戰鬥', 'Dario and the raiding party'),
    '.meter': t('魔王生命值', 'Boss health'),
    '.hud': t('戰場資訊', 'Raid information'),
    '#milestone': titles().skills[1],
    '#avatar': titles().join[1],
    '#close': t('關閉', 'Close'),
  };
  for (const [selector, label] of Object.entries(aria)) $(selector)?.setAttribute('aria-label', label);
  $('#language').textContent = t('EN', '中文');
  $('#language').title = aria['#language'];
}
function localize() {
  document.documentElement.lang = t('zh-Hant-TW', 'en');
  document.title = t('Endless Raid｜無盡討伐', 'Endless Raid | Dario');
  $('meta[name=description]').content = t(
    '召喚你的勇者，集結夥伴擊敗兩階段的 Dario。',
    'Summon your hero and take on Dario in a two-phase live raid.',
  );
  translate();
  soundState();
  screenState();
  stage.unselect();
  notice.classList.remove('visible');
  $('#effect').classList.remove('visible');
  status(Date.now() - lastSuccess < 7000);
  renderedHero = null;
  lastLog = -1;
  if (world.time) render();
  requestAnimationFrame(() => stage.resize());
}
$('#language').onclick = () => {
  switchLanguage();
  localize();
};
function render() {
  const next = world.next[0],
    count = world.heroes.length;
  const down = !!world.downUntil;
  $('#arena').dataset.mood = world.mood;
  $('#arena').dataset.phase = world.phase;
  $('#phase').textContent = phaseLabel(world.phase);
  $('#mood').textContent = mood(world.mood);
  $('#living').textContent = t('存活玩家', 'Alive');
  $('#tally').textContent = fmt(world.active) + ' / ' + fmt(world.goal);
  $('#goal').title = t('查看討伐條件', 'View raid requirements');
  $('#hp').textContent = fmt(world.hp);
  $('#max').textContent = fmt(world.max);
  $('#blood').style.width = $('#lag').style.width = (world.hp / world.max) * 100 + '%';
  $('.meter').setAttribute('aria-valuenow', world.hp);
  $('.meter').setAttribute('aria-valuemax', world.max);
  $('#result').hidden = !down;
  if (down) {
    $('#effect').classList.remove('visible');
    $('#result strong').textContent =
      world.phase === 1 ? t('第一階段突破', 'Phase I cleared') : t('討伐成功！', 'Raid complete!');
  }
  $('#count').textContent = fmt(count);
  $('.group').classList.toggle('large', count >= 1000);
  const guards = world.heroes.filter((h) => h.guard).length;
  $('#players').textContent = fmt(count - guards);
  $('#guards').textContent = guards;
  $('#skill').textContent = skill(next.skill);
  $('.skill-title i').innerHTML = icon(skillArt[next.skill]);
  $('#fraction').textContent = count + ' / ' + next.target;
  $('#charge').style.width = (count / next.target) * 100 + '%';
  $('#milestone').title = t(
    `再 ${next.target - count} 人發動合擊，查看里程碑`,
    `${next.target - count} more for a team attack. View milestones`,
  );
  const latest = world.skillLog[0]?.id ?? 0;
  if (latest !== lastLog) {
    $('#latest').innerHTML = logHTML(world.skillLog.slice(0, 4), world.me) || emptyLog();
    lastLog = latest;
  }
  if (mode === 'skills' || mode === 'goal') contents.innerHTML = dialogContent(mode, world);
  renderMine();
  countdown();
}

function renderMine() {
  const h = mine();
  if (!h) {
    if (player.querySelector('.owned')) {
      player.innerHTML = spectator;
      translate(player);
    }
    if (['rename', 'logout', 'revive'].includes(mode)) modal.close();
    renderedHero = null;
    stage.track(false);
    return;
  }
  const key = JSON.stringify([h.id, h.reviveAt, h.name, h.skillName]);
  if (renderedHero !== key) {
    renderedHero = key;
    const dead = !!h.reviveAt,
      action = dead ? 'revive' : 'focus';
    const locate = dead ? t('查看復活時間', 'View revival timer') : t('找到我的勇者', 'Find my hero');
    const change = t('修改名稱', 'Rename hero'),
      exit = t('登出', 'Sign out');
    player.innerHTML = `<div class="profile">
      <button class="avatar owned" aria-label="${locate}" data-open="${action}"><canvas width="64" height="64"></canvas></button>
      <div class="info">
        <h2><button id="rename" data-open="rename" aria-label="${change}" title="${change}"><span>${escapeHTML(h.name)}</span><i>${icon('pencil')}</i></button></h2>
        <p>${job(h)} · ${gender(h)}<span id="life"></span></p>
      </div>
      <button class="exit" data-open="logout" aria-label="${exit}" title="${exit}"><i>${icon('exit')}</i></button>
    </div>
    <button id="edit-skill" data-open="rename" aria-label="${t('修改技能名稱', 'Edit skill name')}" title="${escapeHTML(playerSkill(h))}"><i>${icon('star')}</i><span>${escapeHTML(playerSkill(h))}</span><i>${icon('pencil')}</i><b>1%</b></button>
    <button class="${dead ? 'secondary' : 'primary'}" data-open="${action}">${dead ? `<i>${icon('heart')}</i>${t('復活倒數', 'Revive in')} <b class="countdown"></b>` : `<i>${icon('target')}</i>${t('定位我的勇者', 'Find my hero')}`}</button>`;
    ready.then(() => {
      const canvas = $('.owned canvas');
      if (canvas && key === renderedHero) portrait(canvas, h);
    });
    if (mode === 'revive' && !dead) modal.close();
  }
  $('#life').innerHTML = `<i>${icon('heart')}</i>${h.hp} HP`;
}
function countdown() {
  const now = Date.now() + offset;
  if (world.downUntil) {
    const s = Math.max(0, Math.ceil((world.downUntil - now) / 1000));
    $('#result>span').textContent =
      (world.phase === 1 ? t('狂暴復活倒數 ', 'Enraged return in ') : t('下一輪倒數 ', 'Next raid in ')) +
      s +
      t(' 秒', 's');
  }
  const hero = mine();
  if (!hero?.reviveAt) return;
  const s = Math.max(0, Math.ceil((hero.reviveAt - now) / 1000));
  const text = [Math.floor(s / 60), s % 60].map((v) => String(v).padStart(2, '0')).join(':');
  document.querySelectorAll('.countdown').forEach((el) => (el.textContent = text));
}
setInterval(countdown, 400);

function apply(frame) {
  if (!frame || frame.waiting || frame.revision < (world.revision || 0)) return;
  lastSuccess = Date.now();
  status(true);
  offset = frame.time - Date.now();
  const before = mine()?.reviveAt;
  if (frame.members) roster.clear();
  for (const h of frame.guards) roster.set(h.id, h);
  for (const id of frame.removed || []) roster.delete(id);
  for (const [id, name, skillName, sprite, palette, slot, hp, reviveAt] of frame.members || frame.patch || [])
    roster.set(id, { id, name, skillName, sprite, palette, slot, hp, reviveAt });
  const last = world.serial;
  const fresh = frame.log.filter((e) => e.id > last && frame.time - e.at < 2200);
  const log = [...frame.log.filter((e) => e.id > last), ...world.log].slice(0, LOG_LIMIT);
  const skillLog = [...frame.skillLog.filter((e) => e.id > last), ...world.skillLog].slice(0, LOG_LIMIT);
  const { members, patch, removed, guards, ...header } = frame;
  Object.assign(world, header, { heroes: [...roster.values()], log, skillLog });
  stage.sync(world, fresh);
  render();
  for (const e of fresh.reverse()) {
    if (
      (e.type === 'heroSkill' ? stage.featured?.id === e.id : fresh.length < 10) ||
      e.who === world.me ||
      e.type === 'victory' ||
      isBossSkill(e.type)
    )
      cue(e.type);
    if (e.type === 'critical' || e.type === 'rise' || isBossSkill(e.type)) showPower(e);
  }
  if (mine()?.reviveAt && !before)
    say(t('勇者陣亡，15 分鐘後自動復活', 'You fell in battle. Revival in 15 minutes.'), 4400);
  if (mine() && !mine().reviveAt && before) say(t('勇者復活，重返戰場！', 'Your hero is back!'));
  if (new URLSearchParams(location.search).has('enter') && sessionReady) {
    history.replaceState({}, '', location.pathname);
    if (world.signedIn && !world.me) show('join');
    if (!world.signedIn)
      say(t('尚未完成 ChatGPT 登入，請重試。', 'ChatGPT sign-in did not finish. Please try again.'), 4400);
  }
}

let sessionReady = false,
  sessionVersion = 0,
  syncing = false,
  connected = true,
  beatPending = false;
async function refresh() {
  if (syncing || !connected) return;
  syncing = true;
  try {
    const url = '/api/world?roster=' + (world.roster || 0) + '&since=' + world.serial;
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw Error('sync');
    apply(await res.json());
  } catch {
    if (Date.now() - lastSuccess > 6000) status(false);
  } finally {
    syncing = false;
  }
}
function post(path, body, keepalive = false) {
  return fetch('/api/' + path + '?tab=' + tab, {
    method: 'POST',
    headers: { 'X-Raid': '1', 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    keepalive,
    signal: keepalive ? undefined : AbortSignal.timeout(10000),
  });
}
async function send(path = 'session', profile) {
  if (!connected || (path === 'session' && beatPending)) return;
  const version = ++sessionVersion;
  beatPending = true;
  try {
    const res = await post(path, profile);
    if (version !== sessionVersion) return;
    if (!res.ok) {
      if (res.status === 401) {
        world.signedIn = false;
        world.me = null;
        show('join');
        return;
      }
      const msg =
        res.status === 429
          ? t('請稍等一秒再儲存。', 'Wait a second before saving again.')
          : t('無法儲存，請稍後再試。', 'Could not save. Try again.');
      const hint = $('#skill-error');
      if (hint) hint.textContent = msg;
      else say(msg);
      return;
    }
    const data = await res.json();
    if (version !== sessionVersion) return;
    sessionReady = true;
    if (world.me !== data.me) {
      lastLog = -1;
      renderedHero = null;
    }
    world.me = data.me;
    const changed = world.signedIn !== data.signedIn;
    world.signedIn = data.signedIn;
    if (path === 'logout') {
      modal.close();
      document.querySelector('#sign-out').click();
      return;
    }
    if (path !== 'session') {
      modal.close();
      say(
        path === 'rename'
          ? t('已儲存勇者設定', 'Hero settings saved')
          : t('勇者已加入，點頭像定位', 'You joined the raid. Tap your portrait to find your hero.'),
      );
    } else if (changed && mode === 'join') show('join');
    if (world.time) render();
    await refresh();
  } catch {
    if (path !== 'session') {
      const msg = t('連線失敗，請稍後再試。', 'Connection failed. Try again.');
      const hint = $('#skill-error');
      if (hint) hint.textContent = msg;
      else say(msg);
    } else if (Date.now() - lastSuccess > 6000) status(false);
  } finally {
    if (version === sessionVersion) beatPending = false;
  }
}
function connect() {
  connected = true;
  send();
  refresh();
}
setInterval(() => {
  if (connected) send();
}, 9500);
const poll = async () => {
  if (!document.hidden) await refresh();
  setTimeout(poll, (Date.now() - lastSuccess > 8500 ? 2600 : 980) + Math.floor(Math.random() * 230));
};
setTimeout(poll, 1000);
window.addEventListener('pagehide', () => {
  connected = false;
  if (world.me) post('leave', null, true).catch(() => {});
});
window.addEventListener('pageshow', (e) => {
  if (e.persisted) connect();
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) connect();
});
window.addEventListener('online', connect);
window.addEventListener('offline', () => status(false));

function renderLog() {
  const filter =
    logFilter === 'all'
      ? logSnapshot
      : logSnapshot.filter((e) => (logFilter === 'player' ? e.type === 'heroSkill' : isBossSkill(e.type)));
  const out = $('#history');
  out.innerHTML =
    logHTML(filter, world.me, true) ||
    `<li class="empty">${t('還沒有技能傷害紀錄', 'No skill damage recorded yet.')}</li>`;
  out.scrollTop = 0;
  document
    .querySelectorAll('[data-filter]')
    .forEach((btn) => btn.setAttribute('aria-pressed', btn.dataset.filter === logFilter));
}
function show(kind, editSkill = false) {
  if (kind === 'focus') {
    notice.classList.remove('visible');
    $('#effect').classList.remove('visible');
    stage.track(true);
    $('#arena').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    return;
  }
  if (!world.time && !['guide', 'join'].includes(kind))
    return say(t('正在連線至戰場…', 'Connecting to the raid…'));
  mode = kind;
  const [art, title] = titles()[kind];
  $('#modal-title').innerHTML = `<i>${icon(art)}</i>${title}`;
  contents.innerHTML = dialogContent(kind, world);
  if (kind === 'log') {
    logFilter = 'all';
    logSnapshot = world.skillLog;
    renderLog();
  }
  if (kind === 'join')
    ready.then(() =>
      document
        .querySelectorAll('[data-sprite]')
        .forEach((el) =>
          el.getContext('2d').drawImage(sprite({ sprite: +el.dataset.sprite, palette: 0 }), 0, 0, 56, 56),
        ),
    );
  if (kind === 'revive') countdown();
  if (!modal.open) modal.showModal();
  const input = $('#hero-name');
  const ability = $('#skill-name');
  if (input) {
    if (kind === 'rename') {
      input.value = mine().name;
      ability.value = mine().skillName || '';
      ability.placeholder = playerSkill({ ...mine(), skillName: '' });
      const field = editSkill ? ability : input;
      field.focus();
      field.select();
    }
    const hint = $('#name-error'),
      defaultHint = hint.textContent;
    input.oninput = () => {
      const length = Array.from(input.value.trim().normalize('NFC')).length;
      $('#name-length').textContent = length + ' / ' + NAME_LIMIT;
      const invalid = length > 0 && !heroName(input.value);
      input.setAttribute('aria-invalid', invalid);
      hint.textContent = invalid ? nameError() : defaultHint;
    };
    input.oninput();
    const skillHint = $('#skill-error');
    const hintText =
      kind === 'rename'
        ? t(
            '每次攻擊有 1% 機率施放。清空可恢復職業預設名。',
            '1% chance per attack. Clear to restore the class default.',
          )
        : skillHint.textContent;
    const updatePreview = () => {
      const clean = skillName(ability.value);
      $('#skill-length').textContent =
        Array.from(ability.value.trim().normalize('NFC')).length + ' / ' + SKILL_LIMIT;
      ability.setAttribute('aria-invalid', clean === null);
      skillHint.textContent = clean === null ? skillError() : hintText;
      if (kind === 'rename') previewSkill($('#skill-preview'), clean || ability.placeholder);
    };
    ability.oninput = updatePreview;
    updatePreview();
    document.fonts.ready.then(() => {
      if (ability.isConnected) updatePreview();
    });
  }
}
contents.addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = $('#hero-name'),
    action = e.submitter?.value || e.target.querySelector('[type=submit]')?.value;
  if (!input || !action) return;
  const name = heroName(input.value);
  if (!name && (action === 'rename' || input.value.trim())) {
    input.setAttribute('aria-invalid', 'true');
    $('#name-error').textContent = nameError();
    input.focus();
    return;
  }
  const ability = $('#skill-name'),
    custom = skillName(ability.value);
  if (custom === null) {
    $('#skill-error').textContent = skillError();
    ability.focus();
    return;
  }
  const profile = {};
  if (name && (action !== 'rename' || name !== mine()?.name)) profile.name = name;
  if (custom || action === 'rename') profile.skillName = custom;
  const buttons = e.target.querySelectorAll('button');
  buttons.forEach((b) => (b.disabled = true));
  await send(action, profile);
  buttons.forEach((b) => (b.disabled = false));
});
document.addEventListener('click', async (e) => {
  const button = e.target.closest('button');
  if (!button || button.form) return;
  if (button.dataset.open) show(button.dataset.open, button.id === 'edit-skill');
  if (button.dataset.action) {
    button.disabled = true;
    await send(button.dataset.action);
    button.disabled = false;
  }
  if (button.dataset.filter) {
    logFilter = button.dataset.filter;
    renderLog();
  }
  if (button.id === 'refresh') {
    logSnapshot = world.skillLog;
    renderLog();
  }
});
modal.addEventListener('click', (e) => {
  const r = modal.getBoundingClientRect();
  if (
    e.target === modal &&
    (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
  )
    modal.close();
});
modal.addEventListener('close', () => {
  mode = '';
  contents.replaceChildren();
});
$('#close').onclick = () => modal.close();
$('#back').onclick = () => stage.track(false);
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || modal.open) return;
  stage.track(false);
  document.body.classList.remove('theater');
  screenState();
});
function setTool(button, on, label, art) {
  button.title = label;
  button.setAttribute('aria-label', label);
  button.setAttribute('aria-pressed', on);
  button.querySelector('i').innerHTML = icon(art);
}
function soundState() {
  setTool(
    $('#sound'),
    sound,
    sound ? t('關閉音效', 'Mute audio') : t('開啟音效', 'Enable audio'),
    sound ? 'sound' : 'mute',
  );
}
$('#sound').onclick = async () => {
  try {
    sound = await toggle();
    soundState();
    say(sound ? t('音效已開啟', 'Audio on') : t('音效已關閉', 'Audio off'), 1300);
  } catch {
    say(t('此瀏覽器無法開啟音效', 'Audio unavailable in this browser.'));
  }
};
function screenState() {
  const full = Boolean(document.fullscreenElement || document.body.classList.contains('theater'));
  document.body.classList.toggle('cinema', full);
  setTool(
    $('#fullscreen'),
    full,
    full ? t('退出全螢幕', 'Exit fullscreen') : t('進入全螢幕', 'Enter fullscreen'),
    full ? 'shrink' : 'expand',
  );
}
$('#fullscreen').onclick = async () => {
  if (document.fullscreenElement) return document.exitFullscreen();
  if (document.body.classList.contains('theater')) document.body.classList.remove('theater');
  else {
    try {
      await document.documentElement.requestFullscreen();
    } catch {
      document.body.classList.add('theater');
    }
  }
  screenState();
};
document.addEventListener('fullscreenchange', screenState);
localize();
connect();
