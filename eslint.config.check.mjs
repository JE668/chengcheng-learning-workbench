import nextConfig from 'eslint-config-next';

const checkConfig = [
  { ignores: ['.next/**','node_modules/**','coverage/**','public/**','next-env.d.ts','test-results/**','playwright-report/**','scripts/**','*.config.{js,mjs,mts,ts}'] },
  ...nextConfig,
  { rules: {
    'react-hooks/set-state-in-effect': 'warn',
    'react-hooks/purity': 'warn',
    'react-hooks/use-memo': 'warn',
    'react-hooks/static-components': 'warn',
    'react-hooks/refs': 'warn',
  }},
];

export default checkConfig;
