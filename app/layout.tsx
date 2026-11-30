import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title:"瓦学妹 · 遊戲時間手帳", description:"留一點時間，俾喜歡嘅遊戲。暮蝶主題遊戲時間管理。", robots:{index:false,follow:false}, referrer:"no-referrer", icons:{icon:"/favicon.svg"} };
export default function RootLayout({children}:{children:React.ReactNode}) { return <html lang="zh-HK"><body>{children}</body></html>; }