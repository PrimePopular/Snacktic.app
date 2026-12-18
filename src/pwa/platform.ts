/** iPhone, iPod or iPad. Recent iPads call themselves a Mac, so they are told apart by having a touch screen. */
export function isIosDevice(): boolean {
  const ua = navigator.userAgent;
  return /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
}
