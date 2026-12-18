export type InstallPlatform = 'android' | 'ios' | 'windows' | 'mac';

export function detectInstallPlatform(
  userAgent: string = '',
  maxTouchPoints: number = 0
): InstallPlatform {
  const ua = userAgent.toLowerCase();

  if (/iphone|ipad|ipod/.test(ua)) {
    return 'ios';
  }

  // iPadOS Safari in desktop mode reports "Macintosh" with touch points > 1
  if (/macintosh|mac os x/.test(ua) && maxTouchPoints > 1) {
    return 'ios';
  }

  if (/android/.test(ua)) {
    return 'android';
  }

  if (/macintosh|mac os x/.test(ua)) {
    return 'mac';
  }

  return 'windows';
}
