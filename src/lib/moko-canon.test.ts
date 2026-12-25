import { describe, expect, it } from 'vitest';
import { mokoChars } from './moko';
import { mokoCollectionByName, COLLECTIBLE_MOKO_NAMES } from './moko-collection';
import { HERO_CHAPTERS } from './story';

describe('奇妙萌可原版人物数据对齐', () => {
  it('S1 六位皇室萌可齐全且分类是皇室', () => {
    for (const name of ['爱心萌可', '正正萌可', '勇气萌可', '盼盼萌可', '唱唱萌可', '幸福萌可']) {
      expect(mokoCollectionByName[name], name).toBeTruthy();
      expect(mokoCollectionByName[name].category, name).toBe('royal');
    }
  });

  it('三科伙伴的物品和口头禅对齐原版', () => {
    expect(mokoChars.heartping.item).toBe('爱心镜子');
    expect(mokoChars.heartping.line).toContain('啾');
    expect(mokoChars.courageping.item).toBe('书本');
    expect(mokoChars.courageping.line).toContain('敬礼');
    expect(mokoChars.courageping.line).not.toContain('无所畏惧');
    expect(mokoChars.singping.item).toBe('麦克风');
    expect(mokoChars.singping.line).toContain('啦啦');
  });

  it('原版不存在的四个原创名字换成了真实萌可并带上真实图鉴头像', () => {
    const map: Record<string, string> = {
      happyping: '笑笑萌可',
      wisejingping: '聪明萌可',
      gentleping: '软软萌可',
      hopeping: '盼盼萌可',
    };
    for (const [key, name] of Object.entries(map)) {
      expect(mokoChars[key].name, key).toBe(name);
      expect(mokoChars[key].img, key).toBeTruthy();
      expect(COLLECTIBLE_MOKO_NAMES, key).toContain(name);
    }
    expect(mokoChars.curiousping.name).toBe('好奇萌可');
    expect(mokoChars.curiousping.category).toBe('mo');
  });

  it('季数与分类对齐原版（S2 宝石 / S3 钥匙 / S4 甜心 / S5 流星）', () => {
    for (const k of ['keyping', 'lockping', 'boxping'])
      expect(mokoChars[k].season, k).toBe('S3 魔法钥匙');
    for (const k of ['gemsping', 'diamondping', 'rubyping'])
      expect(mokoChars[k].season, k).toBe('S2 闪亮宝石');
    for (const k of ['sweetsping', 'cottonping', 'chocoping', 'cakeping'])
      expect(mokoChars[k].season, k).toBe('S4 魔法甜心');
    for (const k of ['meteorping', 'starping', 'cometping', 'auroraping'])
      expect(mokoChars[k].season, k).toBe('S5 闪耀流星');
    expect(mokoChars.auroraping.category).toBe('legend');
    expect(mokoChars.moonping.season).toBe('S5 闪耀流星');
    expect(mokoChars.princeping.category).toBe('prince');
    expect(mokoChars.princessping.category).toBe('jewel');
  });

  it('手写角色除乐美与噜噜外都是图鉴里真实存在的名字', () => {
    const missing: string[] = [];
    for (const [key, c] of Object.entries(mokoChars)) {
      if (key === 'lemei' || key === 'lulu') continue;
      if (!COLLECTIBLE_MOKO_NAMES.includes(c.name)) missing.push(key + ':' + c.name);
    }
    expect(missing).toEqual([]);
  });
});

describe('主线前三章对齐原版剧情', () => {
  const text = (id: string) => (HERO_CHAPTERS.find((c) => c.id === id)?.paragraphs ?? []).join('');
  it('ch1 使用情感星球、心之魔方、夏妮镇、萌可镜盒与乐美公主', () => {
    const t = text('ch1-love');
    for (const word of ['乐美', '心之魔方', '夏妮镇', '萌可镜盒', '爱心光波'])
      expect(t, word).toContain(word);
  });
  it('ch2 的正正萌可用书本和敬礼，不再拿勇气相机', () => {
    const t = text('ch2-courage');
    expect(t).toContain('书本');
    expect(t).toContain('敬礼');
    expect(t).not.toContain('勇气相机');
  });
  it('ch3 的唱唱萌可用麦克风', () => {
    const t = text('ch3-sing');
    expect(t).toContain('麦克风');
    expect(t).not.toContain('甜心铃铛');
  });
});
