/** @type {import('next').NextConfig} */
module.exports = {
  transpilePackages: ['@plunk/ui'],
  output: 'standalone',
  async redirects() {
    return [{source: '/discord', destination: 'https://discord.gg/sAPURyakc4', permanent: false}];
  },
};
