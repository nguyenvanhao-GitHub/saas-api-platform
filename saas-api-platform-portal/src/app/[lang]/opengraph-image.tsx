import { ImageResponse } from 'next/og';
import { LOCALES } from '@/i18n/locales';

export const alt = 'SaaS API Platform';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

/** Drawn once per language at build time, like the pages that show it. */
export function generateStaticParams() {
  return LOCALES.map((lang) => ({ lang }));
}

/** Latin text only: the font that comes with Next has no other letters. */
export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        padding: 96,
        color: '#ffffff',
        backgroundColor: '#020617',
        backgroundImage: 'linear-gradient(135deg, #020617 55%, #0369a1)',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 96,
          height: 96,
          borderRadius: 24,
          fontSize: 60,
          backgroundColor: '#0369a1',
        }}
      >
        S
      </div>
      <div style={{ marginTop: 40, fontSize: 84 }}>SaaS API Platform</div>
      <div style={{ marginTop: 16, fontSize: 40, color: '#7dd3fc' }}>Multi-tenant API gateway</div>
    </div>,
    size,
  );
}
