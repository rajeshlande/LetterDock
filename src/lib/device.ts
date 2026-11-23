export type DevicePlatform = 'ios' | 'android' | 'desktop'

type NavigatorWithHints = Pick<Navigator, 'userAgent' | 'platform' | 'maxTouchPoints'> & {
  userAgentData?: { platform?: string; mobile?: boolean }
}

/** Identify mobile platforms for platform-specific shell behavior; CSS breakpoints
 * still control layout on narrow desktop windows and other device types. */
export function detectDevicePlatform(info: NavigatorWithHints = navigator): DevicePlatform {
  const userAgent = info.userAgent ?? ''
  const platform = info.platform ?? ''
  const clientPlatform = info.userAgentData?.platform ?? ''
  if (/iPad|iPhone|iPod/i.test(userAgent) || /iPad|iPhone|iPod/i.test(platform) || /iOS/i.test(clientPlatform)) return 'ios'
  // iPadOS Safari can expose a desktop Mac user agent while remaining touch-first.
  if (/MacIntel/i.test(platform) && info.maxTouchPoints > 1) return 'ios'
  if (/Android/i.test(userAgent) || /Android/i.test(platform) || /Android/i.test(clientPlatform)) return 'android'
  return 'desktop'
}
