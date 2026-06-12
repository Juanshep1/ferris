import "./globals.css";

export const metadata = {
  title: "FERRIS — your holographic assistant",
  description: "A Jarvis-style desk assistant with a holotable, powered by Hermes. Fluent in Vanta and Harbor.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
