/** @type {import('next').NextConfig} */
module.exports = {
  transpilePackages: ['@plunk/ui'],
  output: 'standalone',
  async headers() {
    return [
      {
        // Loaded by every free-tier email; Next serves public files with max-age=0 by default
        source: '/assets/badge.png',
        headers: [{key: 'Cache-Control', value: 'public, max-age=2592000'}],
      },
    ];
  },
  async redirects() {
    return [{source: '/discord', destination: 'https://discord.gg/sAPURyakc4', permanent: false}];
  },
};
