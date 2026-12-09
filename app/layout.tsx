import type { Metadata } from "next";
import { Google_Sans, Google_Sans_Code } from "next/font/google";
import "./globals.css";

const googleSans = Google_Sans({
  variable: "--font-google-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const googleSansCode = Google_Sans_Code({
  variable: "--font-google-sans-code",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "PhaguSynth | Innodata x H2S AI Hackathon — Track 2",
  description:
    "Physics-grounded adversarial pharmaceutical visual task factory & multi-VLM forensics benchmark built for Vercel + Google Cloud Run.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${googleSans.variable} ${googleSansCode.variable} h-full dark antialiased`}
    >
      <body className="min-h-full flex flex-col selection:bg-[#4285F4]/30 selection:text-[#D3E3FD]">
        {children}
      </body>
    </html>
  );
}
