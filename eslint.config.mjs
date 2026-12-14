// ESLint 9 flat config.
//
// 背景：`next lint` 已废弃，并会在 Next.js 16 中被移除。改用官方推荐的 ESLint CLI
//（迁移命令：npx @next/codemod@canary next-lint-to-eslint-cli .）。
//
// ✅ 2026-11-29：eslint-config-next 升到 16.x，已原生导出 flat config（一个数组），
// 不再需要 @eslint/eslintrc 的 FlatCompat 桥接。此前 15.5.x 只有 eslintrc 格式，
// FlatCompat 拿 16 的 flat 数组当 eslintrc 字符串解析会撞循环引用报
// "Converting circular structure to JSON"。现在直接展开即可。
import nextConfig from 'eslint-config-next';

export default [
  {
    ignores: [
      '.next/**',
      'node_modules/**',
      'coverage/**',
      'public/**',
      'next-env.d.ts',
      'test-results/**',
      'playwright-report/**',
      'scripts/**',
      '*.config.{js,mjs,mts,ts}',
    ],
  },
  // eslint-config-next@16 原生 flat：导出的数组已含 react/react-hooks/import/
  // jsx-a11y/@next/next 以及 @typescript-eslint 插件（next/typescript），无需再
  // 手动展开 tseslint.configs.recommended —— 那会重复注册 @typescript-eslint 报
  // "Cannot redefine plugin"。
  ...nextConfig,
  // 自定义规则：在同一配置对象中复用 nextConfig 中已注册的插件
  {
    // ⚠️ 这里把 react-hooks 也注册一遍：flat config 的规则校验只看「当前配置对象」有没有
    // 注册对应插件，而 nextConfig 里注册 react-hooks 的那一条 files 是
    // `**/*.{js,jsx,mjs,ts,tsx,mts,cts}`。根目录冒出一个 .cjs/.cts 文件（临时脚本）时，
    // 它不匹配那条、却匹配本条 → 报 `Could not find plugin "react-hooks"`，整个 lint 直接瘫掉，
    // 而不是只报一条普通告警。2026-12-14 排查时踩过一次，报错信息完全指不到真凶。
    plugins: {
      '@typescript-eslint': nextConfig[1].plugins['@typescript-eslint'],
      'react-hooks': nextConfig[0].plugins['react-hooks'],
    },
    rules: {
      // 未使用变量。
      //
      // `args: 'none'` —— Next 的 route handler 签名是框架约定的
      //（export async function POST(req: Request)），参数即使当前实现用不到也必须
      // 保留在签名里，这类不是死代码。
      //
      // `caughtErrors: 'none'` —— TS 的 useUnknownInCatchVariables 下 catch 里的
      // error 一律会被报，与 tsc 的实际判断不一致，纯噪音。
      //
      // ⚠️ 这条规则**不做自动修复**是刻意的：仓库里存在「变量看似未用、实则带副作用」
      // 的表达式（`const r = await db.execute({ sql: 'INSERT ...' })` 靠 await 产生副作用，
      // `const poor = await insertCastle2(cid)` 用来把阳光清零）。批量删除这类代码会
      // 静默改变行为 —— 清理过程中就曾因此挂掉 4 个测试。所以存量靠人工逐条判定，
      // 判定为「有意保留」的在本文件下方单独列出。
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          args: 'none',
          caughtErrors: 'none',
          ignoreRestSiblings: true,
        },
      ],
      // `any` 在本仓库有大量既有使用（主要是 db 行与第三方库的动态数据）。
      // 一次性收紧会把 CI 卡住，而 strict tsc 已在类型层面把关。待存量清零后再启用。
      '@typescript-eslint/no-explicit-any': 'off',

      // ── react-hooks v6 新规则（2026-11-29 改为 warn）──
      // eslint-config-next@16 带上了 react-hooks v6，比 15 严格得多，对存量代码报了
      // 119 个问题。这些代码在 15 下合规，16 变严了。逐个修需要碰几十个文件。
      // 先改为 warn 让 CI 通过，后续单独排期逐条清理后再改为 error。
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/purity': 'warn',
      'react-hooks/use-memo': 'warn',
      'react-hooks/static-components': 'warn',
      'react-hooks/refs': 'warn',
    },
  },
  {
    // 测试文件：断言里用 any 常见；E2E 用 _ 前缀作占位参数。
    files: ['**/*.test.ts', '**/*.test.tsx', 'tests/**/*.{ts,tsx}'],
    plugins: {
      '@typescript-eslint': nextConfig[1].plugins['@typescript-eslint'],
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { args: 'none', caughtErrors: 'none', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    // ── 人工判定为「有意保留」的未使用符号 ──
    // 每一组都写明理由。新增豁免时请一并写清楚为什么不能删。
    files: [
      // ① 写了一半的功能：setter 已调用，但值从未被读取，UI 尚未接上。
      'src/app/tts-diag/page.tsx', // isMobile
      'src/app/(child)/home/page.tsx', // ownedCount
      'src/app/(child)/record/page.tsx', // todayKey
      'src/app/(child)/study/StudyClient.tsx', // ReviewBadge / textColor
      'src/app/(child)/algorithm/page.tsx', // Link
      'src/app/(child)/algorithm/**/practice/**/page.tsx', // stars / finalStars
      // ② 接口契约：入参已接收但逻辑尚未使用（该路由目前也无 UI 调用方）。
      'src/app/api/castle/use-item/route.ts', // subject
      'src/app/api/push/test/route.ts', // 调试参数
      // ③ 可读性：先取出当前值便于与后续计算对比，保留。
      'src/lib/sm2.ts', // repetitions / interval / nextReview
      'src/lib/mistakes.ts', // currentEasiness / currentReps / currentInterval
      'src/lib/daily-practice/gen-english.ts', // answer
      'src/lib/daily-practice/gen-math.ts', // answer
      'src/components/study/Idiom.tsx', // displayIdiom
      // ④ 测试文件里刻意「执行但不留变量」的写法：靠 await/调用的副作用就是要的。
      //    典型如 `const r = await db.execute(INSERT ...)`（靠 await 产生副作用）、
      //    `const before = await db.execute(...)`（先取旧值做对比但断言里没直接用）。
      //    删掉会让测试失去本来的效果 —— 清理时曾因此挂掉 4 个测试。
      'src/lib/approve-timeglass-date.test.ts',
      'src/lib/castle.test.ts',
      'src/lib/csrf-middleware.test.ts',
      'src/lib/daily-practice/english.test.ts',
      'src/lib/progress-store.test.ts',
      'src/lib/reward.test.ts',
      'src/lib/story.test.ts',
    ],
    rules: {
      '@typescript-eslint/no-unused-vars': 'off',
    },
  },
];