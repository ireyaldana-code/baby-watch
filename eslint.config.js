'use strict';
const globals = require('globals');

module.exports = [
  { ignores: ['node_modules/', '.buildResult/', 'dist/'] },
  {
    // Código que corre en el reloj: SOLO ES5 (motor web antiguo de Tizen 2.3–4.0).
    // Si el parser falla aquí, has usado sintaxis moderna (let/const, =>, `...`, class...).
    files: ['app/**/*.js'],
    languageOptions: {
      ecmaVersion: 5,
      sourceType: 'script',
      globals: { ...globals.browser, tizen: 'readonly', module: 'writable' }
    },
    rules: {
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }],
      'no-undef': 'error',
      eqeqeq: 'error',
      'no-var': 'off'
    }
  },
  {
    // Tests y herramientas: Node moderno.
    files: ['tests/**/*.js', 'scripts/**/*.js', 'eslint.config.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: { ...globals.node }
    }
  }
];
