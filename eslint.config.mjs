import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

const recommended = firebaseRulesPlugin.configs['flat/recommended'];

const config = [
  {
    ignores: ['dist/**', 'node_modules/**'],
  },
  ...(Array.isArray(recommended) ? recommended : [recommended]),
];

export default config;
