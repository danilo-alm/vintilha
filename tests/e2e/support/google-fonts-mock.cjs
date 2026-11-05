// Consumed through NEXT_FONT_GOOGLE_MOCKED_RESPONSES: the suite must not depend on the network.
// No font file is declared, so the browser uses the same fallback stack as when Inter fails to load.
const css = `@font-face {
  font-family: 'Inter';
  font-style: normal;
  font-weight: 100 900;
  font-display: swap;
  src: local('Inter');
}`;
module.exports = new Proxy({}, { get: () => css });
