import { Capacitor } from '@capacitor/core';

/** iPhone / Android アプリ（Capacitor の WebView）の中で動いているか。ブラウザ版では false。 */
export const isNativeApp: boolean = Capacitor.isNativePlatform();
export const nativePlatform: string = Capacitor.getPlatform();
