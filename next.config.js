/** @type {import('next').NextConfig} */
module.exports = {
  serverExternalPackages: ['@sparticuz/chromium', 'puppeteer-core', 'puppeteer', 'jsdom'],
  outputFileTracingIncludes: {
    '/api/export/pdf': ['./node_modules/@sparticuz/chromium/bin/**'],
  },
}
