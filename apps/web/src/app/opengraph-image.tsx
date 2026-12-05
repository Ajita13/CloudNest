import { ImageResponse } from 'next/og';

export const runtime = 'edge';
export const alt = 'CloudNest — Build. Deploy. Own your cloud.';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        height: '100%',
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '64px',
        backgroundColor: '#0B0B0E',
        backgroundImage: 'radial-gradient(circle at center, #24090D 0%, #050506 75%)',
        color: '#FFFFFF',
        fontFamily: 'sans-serif',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
        <div
          style={{
            width: '52px',
            height: '52px',
            borderRadius: '14px',
            background: '#E5142B',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '26px',
            fontWeight: 700,
            color: '#FFFFFF',
          }}
        >
          CN
        </div>
        <span style={{ fontSize: '28px', fontWeight: 700 }}>
          <span style={{ color: '#E5142B' }}>Cloud</span>
          <span style={{ color: '#FFFFFF' }}>Nest</span>
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
        <div style={{ fontSize: '64px', fontWeight: 800, lineHeight: 1.08 }}>
          Build. Deploy. Own your cloud.
        </div>
        <div style={{ fontSize: '28px', color: '#888888', maxWidth: '900px' }}>
          Personal cloud website builder & instant deployment platform — templates, visual canvas,
          ZIP & GitHub imports.
        </div>
      </div>

      <div style={{ display: 'flex', fontSize: '22px', color: '#E5142B', fontWeight: 700 }}>
        https://&lt;slug&gt;.cloudnest.app
      </div>
    </div>,
    { ...size },
  );
}
