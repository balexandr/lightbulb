import { RefObject } from 'react';
import { ImageSourcePropType, View } from 'react-native';

// Browsers can't photograph a page, so on the web a "picture" is a copy of
// it (shown by components/PagePicture.web.tsx).
interface PageCopy {
  page: HTMLElement;
  // How far each part was scrolled, which copying loses.
  scrolls: [index: number, top: number][];
}

const COPY_PREFIX = 'page-copy:';
const copies = new Map<string, PageCopy>();
let count = 0;

export async function takePagePicture(page: RefObject<View | null>): Promise<PageSource> {
  const original = page.current as unknown as HTMLElement;
  const scrolls = Array.from(original.querySelectorAll('*')).flatMap((part, i): [number, number][] => (part.scrollTop > 0 ? [[i, part.scrollTop]] : []));
  const id = `${COPY_PREFIX}${++count}`;
  copies.set(id, { page: original.cloneNode(true) as HTMLElement, scrolls });
  // One per section is all that's ever turned back to.
  if (copies.size > 6) copies.delete(copies.keys().next().value!);
  return { uri: id };
}

export function placePageCopy(id: string, into: HTMLElement): void {
  const copy = copies.get(id);
  if (!copy) return;
  const page = copy.page.cloneNode(true) as HTMLElement;
  page.style.position = 'absolute';
  page.style.inset = '0';
  into.replaceChildren(page);
  const parts = page.querySelectorAll('*');
  for (const [i, top] of copy.scrolls) {
    if (parts[i]) parts[i].scrollTop = top;
  }
}

// The web's pages are copies, nothing to load or let go of.
export type PageSource = ImageSourcePropType;
export function loadPage(asset: number): Promise<PageSource> {
  return Promise.resolve(asset);
}
export function isLoadedPage(_page: PageSource | undefined): boolean {
  return false;
}
export function dropPage(_page: PageSource | undefined): void {}
