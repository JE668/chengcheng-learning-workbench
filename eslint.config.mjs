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
      // 2026-12-15：存量 any 已逐处收窄（unknown + 局部断言 / 具体行类型），
      // 源码里再出现显式 any 直接报 error（测试文件的断言仍允许，见下方 override）。
      '@typescript-eslint/no-explicit-any': 'error',

      // ── react-hooks v6 新规则（2026-12-15 起 error）──
      // eslint-config-next@16 带上了 react-hooks v6，比 15 严格得多，存量曾报 119 个问题；
      // 2026-11-29 先降为 warn，随后分批真修（set-state-in-effect 用 useMountEffect /
      // useUpdateEffect，其余修纯度与 useMemo）。现在全仓 0 warnings，规则升回 error，
      // 与 scripts/lint-baseline.json 的 0 预算双保险：再出现同类写法 CI 直接红。
      'react-hooks/set-state-in-effect': 'error',
      'react-hooks/purity': 'error',
      'react-hooks/use-memo': 'error',
      'react-hooks/static-components': 'error',
      'react-hooks/refs': 'error',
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
      // 测试里构造失败响应 / 局部桩对象时 any 是合适的逃生口。
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
];
