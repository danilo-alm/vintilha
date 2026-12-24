/**
 * Below `lg` the strip continues the night top bar, edge to edge, and is divided equally among its
 * pages; from `lg` on it is a quiet line above the title, with each tab as wide as its name. It
 * cancels the padding of `#main`, so it must be the first element of the page.
 */
export const areaStrip =
  "night-narrow -mx-4 -mt-4 mb-4 border-b border-divider bg-background sm:-mx-5 lg:mx-0 lg:-mt-2";
export const areaScroller =
  "scroll-fade overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";
/** Equal columns that fill the strip; when the widest name does not fit, all take its width and scroll. */
export const areaList =
  "relative isolate max-lg:grid max-lg:w-max max-lg:min-w-full max-lg:auto-cols-fr max-lg:grid-flow-col lg:flex";
