import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  // nuri.life/ — старая вложенная копия проекта, functions/ — серверный код Firebase
  globalIgnores(['dist', 'nuri.life', 'functions', 'docs', 'node_modules']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      'no-unused-vars': ['error', { ignoreRestSiblings: true }],
    },
  },
  {
    // служебные скрипты в корне запускаются в Node
    files: ['*.{js,mjs,cjs}', 'vite.config.js'],
    languageOptions: { globals: globals.node },
  },
])
