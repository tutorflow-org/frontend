import js from '@eslint/js'
import ts from 'typescript-eslint'
import hooks from 'eslint-plugin-react-hooks'
import globals from 'globals'
export default ts.config(
  { ignores: ['**/*.d.ts', 'dist/', 'test-results/'] },
  js.configs.recommended,
  ...ts.configs.recommended,
  { files: ['src/features/landing/*.js'], languageOptions: { globals: globals.browser } },
  {
    files: ['**/*.{tsx,ts}'],
    plugins: { 'react-hooks': hooks },
    rules: { ...hooks.configs.recommended.rules, 'react-hooks/exhaustive-deps': 'error' },
  },
)
