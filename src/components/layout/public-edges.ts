/**
 * The edges of the public pages. The landing, signing in and signing up share them, so the logo and
 * what starts below it keep their place from one page to the next.
 */
export const publicEdges = "mx-auto w-full max-w-[90rem] px-5 sm:px-8 lg:px-16";
/** The same left edge inside the first of two columns of half the window each. */
export const publicHalfEdges =
  "px-5 sm:px-8 lg:pr-12 lg:pl-[max(4rem,calc(100%-41rem))]";
/** The bar, and the logo in it: a picture, so larger text does not push the link beside it out. */
export const publicBar = "flex min-h-19 items-center";
export const publicLogo = "w-[138px]";
