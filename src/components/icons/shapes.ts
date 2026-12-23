/**
 * The product's own icons, as data: any renderer (web SVG today, react-native-svg later) draws the
 * same shapes. Family rule, taken from the logo's trail that ends in a point: an open line of one
 * weight with round ends, plus one solid part, the point where the money or the attention is.
 *
 * 24 px grid, live area 3 to 21, line 1.75. Utility glyphs (arrows, close, edit) stay in lucide.
 */
export type IconShape = (
  { path: string } | { circle: readonly [x: number, y: number, radius: number] }
) & {
  /** The solid part. One per icon, except where two points make the meaning. */
  solid?: true;
};

export const iconGrid = 24;
export const iconLine = 1.75;

export const iconShapes = {
  /** Home: a house and its door. */
  overview: [
    {
      path: "M4 10.6 12 4l8 6.6v7.9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5Z",
    },
    { path: "M9.5 20v-3.75a2.5 2.5 0 0 1 5 0V20Z", solid: true },
  ],
  /** A wallet, closed by the point. */
  accounts: [
    {
      path: "M17.5 7.5V5.7A1.7 1.7 0 0 0 15.4 4L5 6.2a2.5 2.5 0 0 0-2 2.5V17a3 3 0 0 0 3 3h12a3 3 0 0 0 3-3v-6.5a3 3 0 0 0-3-3H4.5",
    },
    { circle: [16.4, 13.75, 1.9], solid: true },
  ],
  /** Money leaves a point and arrives, in both directions. */
  transactions: [
    { path: "M9 7.5h11.5M17 4l3.5 3.5L17 11" },
    { path: "M15 16.5H3.5M7 13l-3.5 3.5L7 20" },
    { circle: [5, 7.5, 1.9], solid: true },
    { circle: [19, 16.5, 1.9], solid: true },
  ],
  cards: [
    {
      path: "M5.5 5h13A2.5 2.5 0 0 1 21 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5v-9A2.5 2.5 0 0 1 5.5 5Z",
    },
    { path: "M3 8.75h18V12H3Z", solid: true },
    { path: "M6.75 15.5h3.5" },
  ],
  /** Two items settled, one still waiting. */
  review: [
    { path: "M3.5 6.5l1.75 1.75L8.5 4.75M12 6.5h8.5" },
    { path: "M3.5 13l1.75 1.75L8.5 11.25M12 13h8.5" },
    { path: "M12 19.25h8.5" },
    { circle: [5.75, 19.25, 1.9], solid: true },
  ],
  /** Two records and what they have in common. */
  reconciliation: [
    { circle: [8.75, 12, 5.75] },
    { circle: [15.25, 12, 5.75] },
    {
      path: "M12 7.26a5.75 5.75 0 0 1 0 9.48 5.75 5.75 0 0 1 0-9.48Z",
      solid: true,
    },
  ],
  /** The route from here to a point ahead. */
  planning: [
    { circle: [5.5, 18.5, 2] },
    { path: "M7.5 18.5h7a3.25 3.25 0 0 0 0-6.5h-5a3.25 3.25 0 0 1 0-6.5h5" },
    { circle: [18.4, 5.5, 2.4], solid: true },
  ],
  investments: [
    { path: "M3.5 4v13A2.5 2.5 0 0 0 6 19.5h14.5" },
    { path: "M7.5 15.25 11 11l3 2.5 3.6-5" },
    { circle: [18.6, 6.9, 2.4], solid: true },
  ],
  /** Two people settling up. */
  sharing: [
    { circle: [8, 8, 3] },
    {
      path: "M2.75 19v-.75A4.25 4.25 0 0 1 7 14h2a4.25 4.25 0 0 1 4.25 4.25V19",
    },
    { circle: [17, 9, 2.4], solid: true },
    { path: "M16.5 14.25h.75a4 4 0 0 1 4 4V19" },
  ],
  reports: [
    {
      path: "M13.5 3H7a2.5 2.5 0 0 0-2.5 2.5v13A2.5 2.5 0 0 0 7 21h10a2.5 2.5 0 0 0 2.5-2.5V9Z",
    },
    { path: "M13.5 3v6h6" },
    { path: "M8.5 17.25V15" },
    { path: "M10.75 11.5h2.75v6.6h-2.75Z", solid: true },
    { path: "M16 17.25v-3" },
  ],
  assistant: [
    {
      path: "M6.5 4h11A3.5 3.5 0 0 1 21 7.5v6a3.5 3.5 0 0 1-3.5 3.5H12l-4.75 3.75V17H6.5A3.5 3.5 0 0 1 3 13.5v-6A3.5 3.5 0 0 1 6.5 4Z",
    },
    { path: "M8 8.25 11.25 13.25 13.9 9.4" },
    { circle: [15.7, 7.9, 1.5], solid: true },
  ],
  /** A label and its eyelet. */
  organization: [
    {
      path: "M4 5.5V11a2.5 2.5 0 0 0 .73 1.77l6.75 6.75a2.5 2.5 0 0 0 3.54 0l4.5-4.5a2.5 2.5 0 0 0 0-3.54L12.77 4.73A2.5 2.5 0 0 0 11 4H5.5A1.5 1.5 0 0 0 4 5.5Z",
    },
    { circle: [8.6, 8.6, 1.9], solid: true },
  ],
  imports: [
    { path: "M4 13.5V17a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-3.5" },
    { path: "M12 7.5v7.25M8.25 11.25 12 15l3.75-3.75" },
    { circle: [12, 4.6, 1.9], solid: true },
  ],
  connections: [
    { path: "M8.75 3.5v4M15.25 3.5v4M12 17v3.75" },
    {
      path: "M6.25 8h11.5a.75.75 0 0 1 .75.75v2.75a6.5 6.5 0 0 1-13 0V8.75A.75.75 0 0 1 6.25 8Z",
      solid: true,
    },
  ],
  /** Lines of a statement, the rule and the total. */
  balance: [
    { path: "M8 5h12M11.5 9.5H20M4 14h16" },
    {
      path: "M10.5 17.25h9a.75.75 0 0 1 .75.75v1.5a.75.75 0 0 1-.75.75h-9a.75.75 0 0 1-.75-.75V18a.75.75 0 0 1 .75-.75Z",
      solid: true,
    },
  ],
  income: [
    { path: "M15.5 8.5 6 18M6 9.5V18h8.5" },
    { circle: [17.9, 6.1, 2.4], solid: true },
  ],
  expense: [
    { path: "M8.5 15.5 18 6M9.5 6H18v8.5" },
    { circle: [6.1, 17.9, 2.4], solid: true },
  ],
  /** What came in beside what went out, on one base. */
  result: [
    { path: "M3.5 20h17" },
    { path: "M6 4h3.5a.5.5 0 0 1 .5.5v12H5.5v-12A.5.5 0 0 1 6 4Z" },
    {
      path: "M14 9.5h4a.75.75 0 0 1 .75.75v7h-5.5v-7A.75.75 0 0 1 14 9.5Z",
      solid: true,
    },
  ],
  /** The limit and the part of it already used. */
  budget: [
    { path: "M10.75 5.25a7.9 7.9 0 1 0 8 8h-8Z" },
    { path: "M14 3.1a7.2 7.2 0 0 1 6.9 6.9H14Z", solid: true },
  ],
  goal: [
    { path: "M6 21V3.75" },
    {
      path: "M6 4.5c4-1.75 7 1.75 12.25.25.5-.15.9.3.7.75L17.25 9.5l1.7 3.75c.2.45-.1.9-.6 1C13 15.5 10 12.25 6 14Z",
      solid: true,
    },
  ],
  /** Everything owned, one layer over the other. */
  netWorth: [
    {
      path: "M11.3 3.4 4 7a.8.8 0 0 0 0 1.45l7.3 3.6a1.6 1.6 0 0 0 1.4 0l7.3-3.6A.8.8 0 0 0 20 7l-7.3-3.6a1.6 1.6 0 0 0-1.4 0Z",
      solid: true,
    },
    { path: "m3.75 12.25 7.5 3.7a1.7 1.7 0 0 0 1.5 0l7.5-3.7" },
    { path: "m3.75 16.75 7.5 3.7a1.7 1.7 0 0 0 1.5 0l7.5-3.7" },
  ],
  invoice: [
    {
      path: "M5 20.5v-15A2.5 2.5 0 0 1 7.5 3h9A2.5 2.5 0 0 1 19 5.5v15L16.67 19l-2.34 1.5L12 19l-2.33 1.5L7.33 19Z",
    },
    { path: "M8.75 7.75h6.5" },
    { path: "M8.75 11.25h6.5v3h-6.5Z", solid: true },
  ],
  agenda: [
    {
      path: "M6 5h12a2.5 2.5 0 0 1 2.5 2.5V18a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 18V7.5A2.5 2.5 0 0 1 6 5Z",
    },
    { path: "M3.5 10h17M8 3v3.5M16 3v3.5" },
    { circle: [15.5, 15.25, 2.2], solid: true },
  ],
  categories: [
    {
      path: "M4.5 4H9a.5.5 0 0 1 .5.5V9a.5.5 0 0 1-.5.5H4.5A.5.5 0 0 1 4 9V4.5A.5.5 0 0 1 4.5 4Z",
    },
    { circle: [17.25, 6.75, 3.25], solid: true },
    { path: "M6.75 14.25 10 20H3.5Z" },
    {
      path: "M15 14.5h4.5a.5.5 0 0 1 .5.5v4.5a.5.5 0 0 1-.5.5H15a.5.5 0 0 1-.5-.5V15a.5.5 0 0 1 .5-.5Z",
    },
  ],
  merchants: [
    {
      path: "M5.8 3.5h12.4a1 1 0 0 1 .9.55l2.15 4.45a3.05 3.05 0 0 1-6.1 0 3.15 3.15 0 0 1-6.3 0 3.05 3.05 0 0 1-6.1 0L4.9 4.05a1 1 0 0 1 .9-.55Z",
      solid: true,
    },
    {
      path: "M4.75 14.25V18a2.5 2.5 0 0 0 2.5 2.5h9.5a2.5 2.5 0 0 0 2.5-2.5v-3.75",
    },
    { path: "M9.75 20.5V16h4.5v4.5" },
  ],
  notifications: [
    {
      path: "M12 3.5a5.75 5.75 0 0 0-5.75 5.75c0 4-1.25 5.75-2.25 6.75h16c-1-1-2.25-2.75-2.25-6.75A5.75 5.75 0 0 0 12 3.5Z",
    },
    { path: "M9.25 18.75h5.5a2.75 2.75 0 0 1-5.5 0Z", solid: true },
  ],
  /** A financial institution without its own logo. */
  bank: [
    { path: "M3.5 9 12 4l8.5 5Z" },
    { path: "M6.5 12.25v4M12 12.25v4M17.5 12.25v4" },
    {
      path: "M4.5 18.25h15a.75.75 0 0 1 .75.75v.75a.75.75 0 0 1-.75.75h-15a.75.75 0 0 1-.75-.75V19a.75.75 0 0 1 .75-.75Z",
      solid: true,
    },
  ],
  /** Account types without a bank logo. */
  savings: [
    {
      path: "M6 4.5h12a2 2 0 0 1 2 2v10.75a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6.5a2 2 0 0 1 2-2ZM7 19.25V21M17 19.25V21",
    },
    { circle: [12, 11.9, 2.2], solid: true },
    { path: "M12 7.4v1.4M12 15v1.4M7.5 11.9h1.4M15.1 11.9h1.4" },
  ],
  payment: [
    {
      path: "M8.5 3h7A2.5 2.5 0 0 1 18 5.5v13a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 6 18.5v-13A2.5 2.5 0 0 1 8.5 3Z",
    },
    { path: "M10.5 17.75h3" },
    { circle: [12, 9.75, 2.4], solid: true },
  ],
  cash: [
    {
      path: "M4.5 6h15A1.5 1.5 0 0 1 21 7.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 16.5v-9A1.5 1.5 0 0 1 4.5 6Z",
    },
    { circle: [12, 12, 2.6], solid: true },
    { path: "M6.5 12h.01M17.5 12h.01" },
  ],
  debt: [
    { circle: [12, 12, 8.75] },
    { path: "m15.25 8.75-6.5 6.5" },
    { circle: [9.1, 9.1, 1.5], solid: true },
    { circle: [14.9, 14.9, 1.5], solid: true },
  ],
  /** Categories: what the money was for. */
  groceries: [
    {
      path: "M3 4h1.9a1 1 0 0 1 1 .8l1.75 9A1.5 1.5 0 0 0 9.1 15h8.3a1.5 1.5 0 0 0 1.45-1.1L20.5 7.75H6.4",
    },
    { circle: [9.75, 19, 1.8], solid: true },
    { circle: [16.75, 19, 1.8], solid: true },
  ],
  food: [
    { path: "M4.75 3.5v4.25a2.75 2.75 0 0 0 5.5 0V3.5M7.5 3.5v17M17.5 13v7.5" },
    {
      path: "M18.4 3.5c-3 1-4.4 4-4.4 7.6v2.4a.75.75 0 0 0 .75.75h3.65Z",
      solid: true,
    },
  ],
  housing: [
    {
      path: "M11.4 3.3 3 10a.8.8 0 0 0 .5 1.4h17A.8.8 0 0 0 21 10l-8.4-6.7a1 1 0 0 0-1.2 0Z",
      solid: true,
    },
    {
      path: "M5.5 14v4.5A1.5 1.5 0 0 0 7 20h10a1.5 1.5 0 0 0 1.5-1.5V14M12 16v4",
    },
  ],
  transport: [
    {
      path: "M4 12l1.9-4.5A2.25 2.25 0 0 1 8 6h8a2.25 2.25 0 0 1 2.1 1.5L20 12v4.5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1ZM4 12h16",
    },
    { circle: [7.75, 17.75, 2.1], solid: true },
    { circle: [16.25, 17.75, 2.1], solid: true },
  ],
  shopping: [
    {
      path: "M5.6 8h12.8l1.1 10.8A1.5 1.5 0 0 1 18 20.5H6a1.5 1.5 0 0 1-1.5-1.7ZM8.75 8V6.75a3.25 3.25 0 0 1 6.5 0V8",
    },
    { circle: [12, 14, 2.2], solid: true },
  ],
  health: [
    {
      path: "M12 20.25 4.6 12.9a4.7 4.7 0 0 1 6.6-6.7l.8.8.8-.8a4.7 4.7 0 0 1 6.6 6.7Z",
    },
    {
      path: "M10.9 9h2.2v2.1h2.1v2.2h-2.1v2.1h-2.2v-2.1H8.8v-2.2h2.1Z",
      solid: true,
    },
  ],
  education: [
    {
      path: "M12.4 4.1a1 1 0 0 0-.8 0L2.75 8.4a.7.7 0 0 0 0 1.2l8.85 4.3a1 1 0 0 0 .8 0l8.85-4.3a.7.7 0 0 0 0-1.2Z",
      solid: true,
    },
    {
      path: "M6.25 14.25v3c1.5 1.5 3.5 2.25 5.75 2.25s4.25-.75 5.75-2.25v-3M21 12v4",
    },
  ],
  utilities: [
    {
      path: "M9 15.75c0-1.4-.7-2.3-1.6-3.4a5.9 5.9 0 1 1 9.2 0c-.9 1.1-1.6 2-1.6 3.4Z",
    },
    {
      path: "M8.75 18.25h6.5v.25a2.5 2.5 0 0 1-2.5 2.5h-1.5a2.5 2.5 0 0 1-2.5-2.5Z",
      solid: true,
    },
  ],
  leisure: [
    {
      path: "M5 6h14a1.5 1.5 0 0 1 1.5 1.5V10a2 2 0 0 0 0 4v2.5A1.5 1.5 0 0 1 19 18H5a1.5 1.5 0 0 1-1.5-1.5V14a2 2 0 0 0 0-4V7.5A1.5 1.5 0 0 1 5 6Z",
    },
    {
      path: "M10 9.4v5.2a.5.5 0 0 0 .75.43l4.4-2.6a.5.5 0 0 0 0-.86l-4.4-2.6A.5.5 0 0 0 10 9.4Z",
      solid: true,
    },
  ],
  travel: [
    { path: "M12 21s-7-5.9-7-11a7 7 0 0 1 14 0c0 5.1-7 11-7 11Z" },
    { circle: [12, 10, 2.5], solid: true },
  ],
  work: [
    {
      path: "M5 7.5h14A1.5 1.5 0 0 1 20.5 9v9a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18V9A1.5 1.5 0 0 1 5 7.5ZM8.5 7.5V6A1.5 1.5 0 0 1 10 4.5h4A1.5 1.5 0 0 1 15.5 6v1.5M3.5 12.5h17",
    },
    { circle: [12, 12.75, 2], solid: true },
  ],
  extras: [
    { circle: [9.75, 13.75, 6.5] },
    { path: "M9.75 11v5.5" },
    {
      path: "M17.4 2.75h2.2v2.4H22v2.2h-2.4v2.4h-2.2v-2.4H15v-2.2h2.4Z",
      solid: true,
    },
  ],
  family: [
    { circle: [12, 12.5, 8] },
    {
      path: "M9 15.75c.8.8 1.85 1.25 3 1.25s2.2-.45 3-1.25M12 4.5c1.6.1 2.1 1.5 1 2.5",
    },
    { circle: [9, 12, 1.25], solid: true },
    { circle: [15, 12, 1.25], solid: true },
  ],
  pets: [
    {
      path: "M12 11.5c-2.8 0-5.25 2.8-5.25 5.4a2.6 2.6 0 0 0 2.65 2.6c1 0 1.6-.5 2.6-.5s1.6.5 2.6.5a2.6 2.6 0 0 0 2.65-2.6c0-2.6-2.45-5.4-5.25-5.4Z",
      solid: true,
    },
    { circle: [4.75, 11.5, 1.5] },
    { circle: [9.1, 6.25, 1.6] },
    { circle: [14.9, 6.25, 1.6] },
    { circle: [19.25, 11.5, 1.5] },
  ],
  subscriptions: [
    {
      path: "M4.5 11A7.6 7.6 0 0 1 18.4 7.8M19 4v4h-4M19.5 13A7.6 7.6 0 0 1 5.6 16.2M5 20v-4h4",
    },
    { circle: [12, 12, 2.4], solid: true },
  ],
  gifts: [
    {
      path: "M4.25 8h15.5a.75.75 0 0 1 .75.75v2.5a.75.75 0 0 1-.75.75H4.25a.75.75 0 0 1-.75-.75v-2.5A.75.75 0 0 1 4.25 8Z",
      solid: true,
    },
    {
      path: "M5.25 14.5V19a1.5 1.5 0 0 0 1.5 1.5h10.5a1.5 1.5 0 0 0 1.5-1.5v-4.5M12 14.5v6M12 7.5C8.75 7.5 7 6.6 7 5.1 7 3 10.75 2.6 12 7.5c1.25-4.9 5-4.5 5-2.4 0 1.5-1.75 2.4-5 2.4Z",
    },
  ],
  clothing: [
    {
      path: "M8 4 3 7l1.75 4 2.75-1v9a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1v-9l2.75 1L21 7l-5-3",
    },
    { path: "M7.9 3.2h8.2a4.1 4.1 0 0 1-8.2 0Z", solid: true },
  ],
  taxes: [
    {
      path: "M12 3.75c4.1 0 7.25 1.3 7.25 3.1S16.1 10 12 10 4.75 8.65 4.75 6.85 7.9 3.75 12 3.75Z",
      solid: true,
    },
    {
      path: "M4.75 11c0 1.7 3.1 3 7.25 3s7.25-1.3 7.25-3M4.75 16c0 1.7 3.1 3 7.25 3s7.25-1.3 7.25-3",
    },
  ],
  /** Nothing chosen yet. */
  uncategorized: [
    {
      path: "M8.5 4.25a8.5 8.5 0 0 1 7 0M19.75 8.5a8.5 8.5 0 0 1 0 7M15.5 19.75a8.5 8.5 0 0 1-7 0M4.25 15.5a8.5 8.5 0 0 1 0-7",
    },
    { circle: [12, 12, 2.1], solid: true },
  ],
} as const satisfies Record<string, readonly IconShape[]>;

export type IconName = keyof typeof iconShapes;
