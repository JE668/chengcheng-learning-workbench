/**
 * ESLint 警告预算门禁。
 *
 * 为什么需要它：`pnpm lint` 有警告也返回 0，告警会一直躺在输出里没人管，
 * 新代码加进来的告警同样淹没在噪音中。当前全仓 0 warnings（2026-12-14 归零），
 * 基线的存在是为了让第一条新增告警立刻显形。
 * 本脚本用 ESLint Node API 跑一遍全仓，然后：
 *   1. error 一律失败（一条都不许有）；
 *   2. 每种规则的 warning 条数不许超过 scripts/lint-baseline.json 里的预算；
 *   3. 基线里没有的规则出现 warning 也失败（新类型告警需要先确认再进基线）。
 * 修好告警后请同步下调基线数字（棘轮只往下走）。
 */
import { ESLint } from 'eslint';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const baseline = JSON.parse(readFileSync(join(ROOT, 'scripts/lint-baseline.json'), 'utf8'));

const eslint = new ESLint({ cwd: ROOT });
const results = await eslint.lintFiles(['.']);

const counts = {};
const errors = [];
for (const file of results) {
  for (const msg of file.messages) {
    if (msg.severity === 2) {
      errors.push(`${file.filePath.replace(ROOT + '/', '')}:${msg.line} ${msg.ruleId ?? ''}`);
      continue;
    }
    const rule = msg.ruleId ?? '(no-rule)';
    counts[rule] = (counts[rule] ?? 0) + 1;
  }
}

const totalWarnings = Object.values(counts).reduce((a, b) => a + b, 0);
const problems = [];

if (errors.length) problems.push(`ESLint error ${errors.length} 条：`, ...errors.map((e) => '  ' + e));

for (const [rule, count] of Object.entries(counts).sort((a, b) => b[1] - a[1])) {
  const budget = baseline.rules[rule];
  if (budget === undefined) {
    problems.push(`新类型告警 ${rule} × ${count}（基线里没有，确认后写进 scripts/lint-baseline.json）`);
  } else if (count > budget) {
    problems.push(`${rule} ${count} 条 > 预算 ${budget} 条（新增了告警，先修掉再提交）`);
  } else if (count < budget) {
    console.log(`⬇️  ${rule} ${budget} → ${count}，可以把 scripts/lint-baseline.json 里的预算下调`);
  }
}

if (totalWarnings > baseline.totalWarnings) {
  problems.push(`warning 总数 ${totalWarnings} > 预算 ${baseline.totalWarnings}`);
}

if (problems.length) {
  console.error('❌ ESLint 预算检查未通过：');
  for (const p of problems) console.error('  ' + p);
  process.exit(1);
}

console.log(`✅ ESLint 预算通过：0 errors / ${totalWarnings} warnings（预算 ${baseline.totalWarnings}）`);
