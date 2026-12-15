import { bossSkills } from './skills.js';
const key = 'endless-raid-language';
export let english = false;
try {
  const stored = localStorage.getItem(key);
  english = stored ? stored === 'en' : !navigator.language.toLowerCase().startsWith('zh');
} catch {}
export function switchLanguage() {
  english = !english;
  try {
    localStorage.setItem(key, english ? 'en' : 'zh-Hant');
  } catch {}
}
export const t = (zh, en) => (english ? en : zh);

export const job = (h) =>
  t(
    ['騎士', '法師', '遊俠', '刺客', '祭司', '狂戰士'],
    ['Knight', 'Mage', 'Ranger', 'Rogue', 'Cleric', 'Berserker'],
  )[h.sprite >> 1];
export const gender = (h) => (h.sprite % 2 ? t('女', 'F') : t('男', 'M'));
export const skill = (i) =>
  t(['天雷降臨', '星火隕落', '極光破曉', '聖劍裁決'], ['Thunder', 'Starfall', 'Aurora', 'Judgment'])[i];
// Dario's moves keep their English titles in both locales.
export const spell = (name) => bossSkills[name];
export const playerSkill = (hero) =>
  hero.skillName ||
  t(
    ['曙光斬', '極寒星雨', '逐風連擊', '幻影夜襲', '聖光裁決', '裂地咆哮'],
    ['Dawn Slash', 'Frostfall', 'Gale Volley', 'Night Mirage', 'Divine Verdict', 'Earthshaker'],
  )[hero.sprite >> 1];
export const skillError = () =>
  t(
    '上限 20 字，請以文字或數字開頭。可用空格、底線、連字號、驚嘆號和問號。',
    'Use up to 20 characters. Start with a letter or number. Spaces, underscores, hyphens, ! and ? are allowed.',
  );
export const mood = (state) =>
  ({
    idle: t('輕蔑', 'Unimpressed'),
    battle: t('迎戰', 'Engaged'),
    rage: t('狂暴', 'Enraged'),
    down: t('已擊敗', 'Defeated'),
  })[state];
export const phaseLabel = (n) => t(n === 1 ? '第一階段' : '第二階段', n === 1 ? 'Phase I' : 'Phase II');
const guardNames = [
  'Leon',
  'Lena',
  'Ori',
  'Lulu',
  'Finn',
  'Mila',
  'Kage',
  'An',
  'Yuri',
  'Lia',
  'Rock',
  'Vayne',
];
export function displayName(h) {
  if (english && /^g\d+$/.test(h.who ?? h.id)) return guardNames[Number((h.who ?? h.id).slice(1))] || h.name;
  return h.name;
}
export const taunt = (i) =>
  t(
    ['就這點本事？', '你們在搔癢嗎？', '再多找幾個吧。', '我先散個步。'],
    ['Is that it?', 'That tickles.', 'Bring friends.', 'Time for a stroll.'],
  )[i % 4];
export const nameError = () =>
  t(
    '請輸入 1 到 12 字，首字用文字或數字，可加入空格、連字號、底線或間隔號。',
    'Use 1–12 characters. Start with a letter or number. Spaces, hyphens, underscores and · are allowed.',
  );
export const titles = () => ({
  guide: ['book', t('戰場指南', 'Battle guide')],
  skills: ['bolt', t('合擊里程碑', 'Team attacks')],
  log: ['scroll', t('技能傷害紀錄', 'Skill damage log')],
  join: ['sword', t('登入參戰', 'Join the raid')],
  logout: ['exit', t('離開戰場', 'Leave the raid')],
  rename: ['pencil', t('編輯勇者', 'Edit hero')],
  revive: ['heart', t('等待復活', 'Awaiting revival')],
  goal: ['demon', t('討伐進度', 'Raid progress')],
});
export const rules = () => [
  [
    'party',
    t('召喚你的勇者', 'Summon your hero'),
    t(
      '登入時可以取名，留空就隨機命名。職業、外觀與性別由系統決定。點頭像追蹤勇者，點名字旁的筆就能改名。',
      'Choose a name or leave it blank for a random one. Class, appearance and gender are random. Tap your portrait to follow your hero or the pencil to rename them.',
    ),
  ],
  [
    'bolt',
    t('集結勇者，發動合擊', 'Team attacks'),
    t(
      '合擊計入 12 位守衛與所有在線玩家。總人數達到 13、15 人後，每增加 5 人會發動一次合擊。同一門檻冷卻 3 分鐘。',
      'Team attacks count all online players and 12 guards. Trigger them at 13, 15 and every 5 more. Each milestone has a 3-minute cooldown.',
    ),
  ],
  [
    'fire',
    t('從輕蔑到反擊', 'Drawing his attention'),
    t(
      '存活玩家未滿 3 人時，Dario 只會閒晃、嘲諷，輕傷也會自行恢復。滿 3 人後，他會橫掃扇形區域、召喚多顆隕石、震擊全場，也會重擊和吸血。',
      'With fewer than 3 living players, Dario strolls, taunts and shrugs off damage. At 3 he fights back with a fiery sweep, meteors, a shockwave, heavy strikes and life drain.',
    ),
  ],
  [
    'demon',
    t('兩階段討伐', 'Two phases'),
    t(
      '只有在線且存活的玩家計入討伐。1,001 人觸發第一階段的最後一擊。12 秒後 Dario 以 2,500 萬生命回歸，技能更快、更強，須集結 5,000 人才能獲勝。30 秒後開始新一輪。',
      'Only living players online count for the final blow. Defeat phase I at 1,001. After 12 seconds Dario returns with 25 million HP and faster, stronger attacks. Defeat phase II at 5,000. A new round begins 30 seconds later.',
    ),
  ],
  [
    'heart',
    t('陣亡與回歸', 'Defeat and revival'),
    t(
      '首次參戰或復活有 8 秒保護。陣亡 15 分鐘後自動復活。離線時勇者消失，倒數照常。守衛倒下則由後備守衛接替。',
      'New and revived heroes get 8 seconds of protection. Heroes revive after 15 minutes, even if you disconnect. Leaving removes your hero from play. Fallen guards are replaced immediately.',
    ),
  ],
  [
    'star',
    t('專屬技能', 'Signature skills'),
    t(
      '參戰時可為技能命名，之後可在自己的勇者卡片上修改。留空使用職業預設名。每次出手有 1% 機率施放，傷害以大紅字顯示。戰報只記錄玩家與 Dario 的技能實際造成的傷害，範圍技顯示總傷害。',
      'Name your skill when joining or edit it on your hero card. A blank name uses your class default. Each attack has a 1% chance to cast it. Large red numbers show the damage. The log shows only skill damage from players and Dario, summed across targets.',
    ),
  ],
];
