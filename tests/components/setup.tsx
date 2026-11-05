import "@testing-library/jest-dom/vitest";
import type { AnchorHTMLAttributes, ImgHTMLAttributes } from "react";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";
import { navigation } from "./render";

afterEach(() => {
  cleanup();
  navigation.reset();
  document.body.style.overflow = "";
  vi.unstubAllGlobals();
});

vi.mock("next/navigation", async () => {
  const { navigation: state } = await import("./render");
  return {
    useRouter: () => state.router,
    usePathname: () => state.pathname,
    useSearchParams: () => state.searchParams,
    useParams: () => ({}),
    redirect: (to: string) => {
      throw new Error(`redirect:${to}`);
    },
  };
});
vi.mock("next/link", () => ({
  useLinkStatus: () => ({ pending: false }),
  default: ({
    href,
    children,
    prefetch,
    ...props
  }: AnchorHTMLAttributes<HTMLAnchorElement> & {
    href: string;
    prefetch?: boolean;
  }) => {
    void prefetch;
    return (
      <a href={href} {...props}>
        {children}
      </a>
    );
  },
}));
vi.mock("next/image", () => ({
  default: ({
    unoptimized,
    alt,
    ...props
  }: ImgHTMLAttributes<HTMLImageElement> & { unoptimized?: boolean }) => {
    void unoptimized;
    // eslint-disable-next-line @next/next/no-img-element
    return <img alt={alt} {...props} />;
  },
}));

// Browser features jsdom does not implement. The real ones are covered by the Playwright suite.
const dialog = window.HTMLDialogElement.prototype;
dialog.showModal = function showModal(this: HTMLDialogElement) {
  this.setAttribute("open", "");
};
dialog.close = function close(this: HTMLDialogElement) {
  this.removeAttribute("open");
};
const element = window.HTMLElement.prototype;
element.showPopover ??= function showPopover(this: HTMLElement) {
  this.setAttribute("data-popover-open", "");
};
element.hidePopover ??= function hidePopover(this: HTMLElement) {
  this.removeAttribute("data-popover-open");
};
window.Element.prototype.scrollIntoView ??= () => undefined;
window.Element.prototype.hasPointerCapture ??= () => false;
window.Element.prototype.releasePointerCapture ??= () => undefined;
window.Element.prototype.setPointerCapture ??= () => undefined;
window.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
window.matchMedia ??= ((query: string) => ({
  matches: false,
  media: query,
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
  addListener: () => undefined,
  removeListener: () => undefined,
})) as unknown as typeof window.matchMedia;
