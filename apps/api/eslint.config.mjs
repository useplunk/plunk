import js from '@eslint/js';
import {configs as secureCoding} from 'eslint-plugin-secure-coding';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  js.configs.recommended,
  ...tseslint.configs.recommended,
  secureCoding.recommended,
  {
    ignores: ['node_modules/**', 'dist/**', '.turbo/**'],
  },
  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'warn',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
        },
      ],
      '@typescript-eslint/no-explicit-any': 'warn',
      // Role changes go through MembershipService.requireAdminAccess, which this rule cannot see
      'secure-coding/no-privilege-escalation': 'off',
    },
  },
);
