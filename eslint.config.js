// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  {
    // Projets autonomes, sorties générées et bundle tiers de MapLibre.
    ignores: ["store-screenshots/**", ".expo/**", "dist/**", "web-build/**", "ios/**", "android/**", "site/play/vendor/maplibre-gl.js"],
  },
  {
    files: ["scripts/**/*.{js,cjs,mjs}", "tests/**/*.{js,cjs,mjs}", "__tests__/**/*.{js,jsx,ts,tsx}", "jest/**/*.{js,ts}", "*.config.{js,cjs,mjs}"],
    languageOptions: {
      globals: {
        Buffer: 'readonly',
      },
    },
  },
  {
    files: ["*.config.{js,cjs}", "scripts/**/*.{js,cjs}", "__tests__/**/*.{js,jsx,ts,tsx}", "jest/**/*.{js,ts}"],
    languageOptions: {
      globals: {
        __dirname: 'readonly',
        __filename: 'readonly',
      },
    },
  },
  {
    files: ["__tests__/**/*.{js,jsx,ts,tsx}", "jest/**/*.{js,ts}"],
    languageOptions: {
      globals: {
        jest: 'readonly',
        describe: 'readonly',
        xdescribe: 'readonly',
        fdescribe: 'readonly',
        it: 'readonly',
        xit: 'readonly',
        fit: 'readonly',
        test: 'readonly',
        xtest: 'readonly',
        expect: 'readonly',
        beforeAll: 'readonly',
        beforeEach: 'readonly',
        afterAll: 'readonly',
        afterEach: 'readonly',
      },
    },
  },
]);
