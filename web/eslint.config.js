/**
 * ESLint 扁平配置（ESLint 9）。
 *
 * 之前 `npm run lint` 是一条死脚本：package.json 里有 `eslint .`，但既没有依赖也没有配置，
 * 谁都跑不起来（CI 里那一步也因此叫 "lint-free build"）。这里把门禁补齐：
 *
 * - src/**：浏览器环境，typescript-eslint 推荐规则 + rules-of-hooks / exhaustive-deps
 * - tests/**、scripts/**、根配置：Node 环境
 * - 不检查构建产物与证据（public/、website/、artifacts/ 都是生成物）
 */
import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  {
    ignores: [
      'public/**',
      'website/**',
      'artifacts/**',
      'playwright-report/**',
      'test-results/**',
      'node_modules/**',
    ],
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      // UI 层要和 worker 消息体打交道，显式 any 只出现在少数边界；不鼓励但不当作错误。
      '@typescript-eslint/no-explicit-any': 'warn',
    },
  },
  {
    files: [
      'tests/**/*.ts',
      'scripts/**/*.mjs',
      'vite.config.ts',
      'playwright.config.ts',
      'eslint.config.js',
    ],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: { ...globals.node, ...globals.browser },
    },
    rules: {
      'no-console': 'off',
    },
  },
)
