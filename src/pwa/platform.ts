interface PlatformNavigator {
  userAgent: string;
  maxTouchPoints: number;
}

/** iPadOS Safari asks for desktop sites by default and then claims to be a Mac, which has no touchscreen. */
export function isIos({ userAgent, maxTouchPoints }: PlatformNavigator): boolean {
  return /iPad|iPhone|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}

/** Safari itself: other iOS browsers and in-app web views have different menus or cannot install at all. */
export function isIosSafari(navigator: PlatformNavigator): boolean {
  const { userAgent } = navigator;
  return (
    isIos(navigator) &&
    /Version\/\S+.*Safari\//.test(userAgent) &&
    !/CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|GSA|DuckDuckGo|YaBrowser|Line\/|FBAN|FBAV|Instagram/.test(userAgent)
  );
}
