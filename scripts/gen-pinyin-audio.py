#!/usr/bin/env python3
"""拼音单音节音素库生成器（P0 · 免费、可复现）。

背景：项目旧做法是「借一个同音汉字，让中文 TTS 去念那个字」——多音字、
轻声、缺字的声调都会读错（如 a 的三声没有代表字）。本脚本改为直接产出
「不带调音节 + 声调」→ 单条音频 的音素库：

    public/audio/pinyin/{syllable}{tone}.mp3   e.g. ma1.mp3 / lv4.mp3 / yu2.mp3

做法（全程本地免费工具，零运行时依赖）：
  1. 用 pypinyin 的字典统计出普通话全部合法「音节+声调」组合（约 1400 个）；
  2. 每个组合按 常用度（pypinyin 词组库中出现次数）排候选汉字；
  3. 候选交给 edge-tts（zh-CN-XiaoxiaoNeural，语速 -25%，更适合跟读）合成；
  4. 用基频（F0）轮廓自动做声调验收：
       一声 高平（中位 ≥ 270Hz 且起伏小） / 二声 升调（终点比起始高 ≥ 2.8 半音）
       四声 降调（终点比起始低 ≥ 2.8 半音） / 三声 低平（其余）
     读音声调不对就换下一个候选汉字重试；全部不对就记入 missing（运行时会回退旧逻辑）；
  5. 静音裁边 → 48kbps 单声道 mp3 落盘；生成 src/lib/tts/pinyin-bank.json 清单。

用法：
  /usr/bin/python3 scripts/gen-pinyin-audio.py            # 增量：已有文件跳过
  /usr/bin/python3 scripts/gen-pinyin-audio.py --force    # 全部重生成
  /usr/bin/python3 scripts/gen-pinyin-audio.py --only ma1,ma4 --limit 5

依赖：/usr/bin/python3 里要有 edge_tts、pypinyin、numpy（本机已装），以及 ffmpeg。
注意：edge-tts 是在线免费接口，仅构建期批量用；生成后的 mp3 进仓库，运行时不联网。
"""
import argparse, asyncio, collections, hashlib, json, os, re, subprocess, sys, tempfile, time
import numpy as np
from pypinyin import pinyin, Style
from pypinyin.constants import PINYIN_DICT, PHRASES_DICT
import edge_tts

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, 'public', 'audio', 'pinyin')
BANK_JSON = os.path.join(ROOT, 'src', 'lib', 'tts', 'pinyin-bank.json')
HAN_JSON = os.path.join(ROOT, 'src', 'lib', 'tts', 'pinyin-han-reading.json')
SOURCES_JSON = os.path.join(ROOT, 'scripts', 'pinyin-bank-sources.json')
VOICE = 'zh-CN-XiaoxiaoNeural'
RATE = '-25%'
SR = 16000
KEY_RE = re.compile(r'^[a-z]+[1-4]$')

# 人工保底表（2026-12-20，第二轮缺失的 61 个键里挑出来的）：这些键的 F0 自动验收
# 判不准，但汉字本身是确定的读音，直接指定用这个字合成并跳过 F0 验收：
#   wu1 屋 / o1 喔 / eng1 鞥  —— 一声带 u/o/ng 韵尾，TTS 尾音下沉，被误判成四声
#   shou3 手              —— 全三声（先降后升），旧的「三声 = 低平」规则判成四声
#   le4 勒               —— pypinyin 默认把「勒」读成 lei1，但声母卡 l 的呼读音是 lè
FORCE_CHAR = {'wu1': '屋', 'o1': '喔', 'eng1': '鞥', 'shou3': '手', 'le4': '勒'}


def norm_reading(r):
    if not r: return ''
    r = r.replace('u:', 'v').replace('ü', 'v')
    return r


def build_inventory():
    """all_keys: 全部合法音节+声调；cands[key]: 按常用度排序的候选汉字。"""
    freq = collections.Counter()
    for w in PHRASES_DICT.keys():
        for ch in w:
            freq[ch] += 1
    cands = collections.defaultdict(collections.Counter)
    all_keys = set()
    for code in PINYIN_DICT:
        ch = chr(code)
        try:
            rs = pinyin(ch, style=Style.TONE3, heteronym=True, neutral_tone_with_five=True, errors='ignore')[0]
        except Exception:
            continue
        rs = sorted(set(norm_reading(x) for x in rs))
        mono = len(rs) == 1
        for r in rs:
            if len(r) < 2 or r[-1] not in '1234' or not KEY_RE.match(r): continue
            all_keys.add(r)
            # 词组库里的出现次数作为常用度；单音字优先，多音字降权
            # （多音字也会进候选池：像「啊 / 哦 / 嗯」这类语气词没有单音候选，
            #   必须靠它们 + F0 验收来兜底）
            f = freq.get(ch, 0)
            base = max(1, f) if mono else max(1, f // 8)
            cands[r][ch] += base
    return sorted(all_keys), cands


def pick_candidates(key, cands):
    """候选排序：先常用字（词组频次高），同分时单音字优先；最多给 5 个。"""
    c = cands.get(key)
    if not c: return []
    items = sorted(c.items(), key=lambda kv: (-kv[1], kv[0]))
    return [ch for ch, _ in items[:6]]


# ─── F0 声调验收 ───────────────────────────────────────────
def decode_mp3(path):
    out = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'],
                         capture_output=True).stdout
    return np.frombuffer(out, dtype=np.int16).astype(np.float32) / 32768.0


def f0_summary(x):
    """取浊音段的基频：中位数 + 起/止/最低均值 → 升幅(rise) / 降幅(fall)，单位半音。"""
    hop = int(SR * 0.01); win = int(SR * 0.04)
    f0 = []
    for i in range(0, len(x) - win, hop):
        seg = x[i:i + win]
        if float(np.sqrt(np.mean(seg ** 2))) < 0.02:
            f0.append(0.0); continue
        seg = seg - seg.mean()
        ac = np.correlate(seg, seg, 'full')[win - 1:]
        if ac[0] <= 0:
            f0.append(0.0); continue
        lo = int(SR / 450); hi = min(int(SR / 70), len(ac) - 1)
        k = lo + int(np.argmax(ac[lo:hi]))
        f0.append(SR / k if ac[k] / ac[0] > 0.5 else 0.0)
    f0 = np.array(f0)
    idx = np.where(f0 > 0)[0]
    if len(idx) < 5: return None
    # 丢掉首尾各 1 帧（起音/收音的八度误判），再取连续浊音段
    vv = f0[idx[0]:idx[-1] + 1]; vv = vv[vv > 0]
    if len(vv) < 5: return None
    vv = vv[1:-1] if len(vv) > 8 else vv
    med = float(np.median(vv)); lo = float(np.min(vv))
    m = max(2, len(vv) // 5)
    start = float(np.mean(vv[:m])); end = float(np.mean(vv[-m:]))
    return dict(med=med, rise=12 * float(np.log2(end / lo)), fall=12 * float(np.log2(start / end)))


def classify(summary):
    """一声 高平 / 二声 先略沉后升 / 三声 低平 / 四声 高起后降。"""
    if summary is None: return 0
    med, rise, fall = summary['med'], summary['rise'], summary['fall']
    if med >= 270:
        return 4 if fall >= 2.8 else 1
    if rise >= 2.8 and fall < 2.0: return 2
    if fall >= 2.8: return 4
    return 3


async def synth(text, out, sem, retries=2):
    async with sem:
        for attempt in range(retries + 1):
            try:
                com = edge_tts.Communicate(text, VOICE, rate=RATE)
                data = b''
                async for ch in com.stream():
                    if ch['type'] == 'audio': data += ch['data']
                if len(data) > 500:
                    with open(out, 'wb') as f: f.write(data)
                    return True
            except Exception as e:
                if attempt == retries:
                    sys.stderr.write('  synth fail %s: %s\n' % (text, str(e)[:80]))
                await asyncio.sleep(0.6 * (attempt + 1))
    return False


def trim_to_final(src, dst):
    """裁掉首尾静音，48kbps 单声道 24k。"""
    af = ('silenceremove=start_periods=1:start_duration=0.01:start_threshold=-45dB,'
          'areverse,silenceremove=start_periods=1:start_duration=0.01:start_threshold=-45dB,areverse')
    r = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-af', af,
                        '-ac', '1', '-ar', '24000', '-b:a', '48k', dst], capture_output=True)
    return r.returncode == 0 and os.path.exists(dst) and os.path.getsize(dst) > 500


async def generate_key(key, cands, sem, tmpdir, force):
    final = os.path.join(OUT_DIR, key + '.mp3')
    if os.path.exists(final) and not force:
        return key, 'skip', None
    expected = int(key[-1])
    tried = []
    forced = FORCE_CHAR.get(key)
    pool = pick_candidates(key, cands)
    if forced: pool = [forced] + [c for c in pool if c != forced]
    for ch in pool:
        tmp = os.path.join(tmpdir, key + '_' + str(ord(ch)) + '.mp3')
        ok = await synth(ch, tmp, sem)
        if not ok:
            tried.append(ch + '?'); continue
        if forced == ch:
            tone = expected          # 人工保底：跳过 F0 验收，只要合成成功就用
        else:
            tone = classify(f0_summary(decode_mp3(tmp)))
        if tone != expected:
            tried.append('%s→%s' % (ch, tone or '?')); continue
        if trim_to_final(tmp, final):
            return key, 'gen', ch
        tried.append(ch + '!')
    return key, 'miss', ','.join(tried) or 'no-candidate'


def bank_revision(keys):
    """内容版本号（8 位 hex）：清单里的 key + 每条 mp3 的字节摘要。音频被重新生成 → 版本变 → URL 的 ?v= 变。"""
    h = hashlib.sha1()
    for k in keys:
        h.update(k.encode())
        p = os.path.join(OUT_DIR, k + '.mp3')
        try:
            with open(p, 'rb') as f:
                h.update(hashlib.sha256(f.read()).digest()[:8])
        except OSError:
            h.update(b'-')
    return h.hexdigest()[:8]


def write_han_reading():
    """给「tone=0 且音节不带调」的旧调用点用：汉字默认读音 → 音节+声调。"""
    files = [
        'src/lib/study-data/pinyin.ts',
        'src/lib/pinyin-quest/data.ts',
        'src/lib/game-rules/tone-detective.ts',
        'src/lib/game-rules/pinyin-spell.ts',
        'src/app/(child)/pinyin-blend/page.tsx',
    ]
    chars = set()
    for rel in files:
        p = os.path.join(ROOT, rel)
        if not os.path.exists(p): continue
        s = open(p, encoding='utf-8').read()
        chars.update(re.findall(r'[\u4e00-\u9fff]', s))
    table = {}
    for ch in sorted(chars):
        r = norm_reading(pinyin(ch, style=Style.TONE3, neutral_tone_with_five=True, errors='ignore')[0][0])
        if r and r[-1] in '12345':
            table[ch] = r
    table['勒'] = 'le4'   # 声母卡 l 的呼读音：pypinyin 默认取 lei1，会绕开音素库里的 le4
    os.makedirs(os.path.dirname(HAN_JSON), exist_ok=True)
    with open(HAN_JSON, 'w', encoding='utf-8') as f:
        json.dump(table, f, ensure_ascii=False, indent=0, sort_keys=True)
    return len(table)


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--force', action='store_true')
    ap.add_argument('--only', default='')
    ap.add_argument('--limit', type=int, default=0)
    ap.add_argument('--workers', type=int, default=5)
    ap.add_argument('--verify', action='store_true', help='用 F0 重新验收已有文件，不合格的删掉重生成')
    ap.add_argument('--refresh', action='store_true', help='不动音频，只按磁盘现有文件重写清单与汉字读音表')
    args = ap.parse_args()
    os.makedirs(OUT_DIR, exist_ok=True)
    all_keys, cands = build_inventory()
    print('inventory keys:', len(all_keys), 'with candidates:', len(set(all_keys) & set(cands)))
    todo = all_keys
    if args.refresh:
        todo = []
    elif args.only:
        wanted = set(x.strip() for x in args.only.split(',') if x.strip())
        todo = [k for k in all_keys if k in wanted]
    elif args.limit:
        todo = todo[:args.limit]
    sources = {}
    if os.path.exists(SOURCES_JSON):
        try: sources = json.load(open(SOURCES_JSON, encoding='utf-8'))
        except Exception: sources = {}
    if args.verify:
        bad = []
        for k in todo:
            f = os.path.join(OUT_DIR, k + '.mp3')
            if not os.path.exists(f): continue
            tone = classify(f0_summary(decode_mp3(f)))
            if tone != int(k[-1]):
                bad.append(k)
                os.remove(f)          # 删掉旧的，下面按正常流程重生成
        print('verify: %d files checked, %d failed -> regenerating' % (len(todo), len(bad)), flush=True)
        if bad: print('  redo:', ' '.join(bad), flush=True)
    sem = asyncio.Semaphore(args.workers)
    tmpdir = tempfile.mkdtemp(prefix='pybank_')
    t0 = time.time()
    results = []
    done = 0
    # 分批 gather，边跑边打印进度
    for i in range(0, len(todo), 40):
        batch = todo[i:i + 40]
        rs = await asyncio.gather(*[generate_key(k, cands, sem, tmpdir, args.force) for k in batch])
        results.extend(rs); done += len(batch)
        gen = sum(1 for r in rs if r[1] == 'gen')
        miss = [r for r in rs if r[1] == 'miss']
        print('  .. %d/%d  (+%d)  %.0fs' % (done, len(todo), gen, time.time() - t0), flush=True)
        for r in miss: print('     miss', r[0], r[2], flush=True)
    for k, st, ch in results:
        if st == 'gen' and ch: sources[k] = ch
    if not args.only and not args.limit:
        with open(SOURCES_JSON, 'w', encoding='utf-8') as f:
            json.dump(dict(sorted(sources.items())), f, ensure_ascii=False, indent=0)
    # manifest：只记录磁盘上实际存在的文件
    manifest = {}
    for k in all_keys:
        if os.path.exists(os.path.join(OUT_DIR, k + '.mp3')): manifest[k] = True
    if (not args.only and not args.limit) or args.refresh:
        os.makedirs(os.path.dirname(BANK_JSON), exist_ok=True)
        with open(BANK_JSON, 'w', encoding='utf-8') as f:
            ks = sorted(manifest)
            json.dump({'rev': bank_revision(ks), 'keys': ' '.join(ks)}, f, ensure_ascii=False, indent=0)
        n = write_han_reading()
        print('han readings:', n)
    gen = sum(1 for r in results if r[1] == 'gen')
    miss = [r for r in results if r[1] == 'miss']
    print('DONE gen=%d miss=%d skip=%d total_on_disk=%d in %.0fs' % (
        gen, len(miss), sum(1 for r in results if r[1] == 'skip'), len(manifest), time.time() - t0))
    if miss: print('missing:', ' '.join(r[0] for r in miss))

if __name__ == '__main__':
    asyncio.run(main())
