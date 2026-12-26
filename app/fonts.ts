import localFont from "next/font/local";
const display = localFont({ src: "./fonts/cormorant.woff2", weight: "300 700", variable: "--f-display", adjustFontFallback: "Times New Roman" });
const ui = localFont({ src: "./fonts/manrope.woff2", weight: "200 800", variable: "--f-ui" });
const arabic = localFont({ src: "./fonts/kufi.woff2", weight: "100 900", variable: "--f-ar", preload: false, adjustFontFallback: false });
export const fonts = `${display.variable} ${ui.variable} ${arabic.variable}`;
