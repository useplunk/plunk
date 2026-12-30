/** @type {import('next').NextConfig} */
module.exports = {
  transpilePackages: ['@plunk/ui'],
  output: 'standalone', // Optimized for Docker
  // Approving an app on /connect must not be possible from a page that shows it inside a frame
  headers: async () => [
    {
      source: '/connect/:path*',
      headers: [
        {key: 'Content-Security-Policy', value: "frame-ancestors 'none'"},
        {key: 'X-Frame-Options', value: 'DENY'},
      ],
    },
  ],
};
