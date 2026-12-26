/** The pages of an area in one line: each as wide as its name, on a thin rule. What is left scrolls. */
export const areaStrip = "min-w-0";
/** The strip alone at the top of a page, before its title. */
export const areaTop = "-mt-1 mb-4 border-b border-divider";
/** The line under the title of an area (`AreaHead`), where the period may stand on the right. */
export const areaRow =
  "flex items-center justify-between gap-x-4 border-b border-divider";
export const areaScroller =
  "scroll-fade overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";
export const areaList =
  "relative flex w-max min-w-full gap-x-5 max-[22.4rem]:gap-x-3.5 sm:gap-x-6.5";
