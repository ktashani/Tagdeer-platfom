import { ImageResponse } from 'next/og';

export const runtime = 'edge';

const ARABIC_REGEX = /[\u0600-\u06FF]/;

function cleanParam(val, fallback, maxLen = 80) {
    if (!val) return fallback;
    return String(val).replace(/[\r\n<>]/g, ' ').trim().slice(0, maxLen) || fallback;
}

async function loadArabicFontIfNeeded(text) {
    if (!ARABIC_REGEX.test(text)) return null;
    try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 1800);
        const cssRes = await fetch(
            'https://fonts.googleapis.com/css2?family=Cairo:wght@700&display=swap',
            {
                signal: controller.signal,
                headers: {
                    // Request TTF/WOFF (not WOFF2) because Satori supports TTF/OTF/WOFF
                    'User-Agent': 'Mozilla/5.0 (compatible; TagdeerOG/1.0)',
                },
            }
        );
        if (!cssRes.ok) {
            clearTimeout(timer);
            return null;
        }
        const css = await cssRes.text();
        const match = css.match(/src:\s*url\(([^)]+)\)\s*format\(['"](?:truetype|opentype|woff)['"]\)/);
        if (!match?.[1]) {
            clearTimeout(timer);
            return null;
        }
        const fontRes = await fetch(match[1], { signal: controller.signal });
        clearTimeout(timer);
        if (!fontRes.ok) return null;
        return await fontRes.arrayBuffer();
    } catch {
        return null;
    }
}

export async function GET(request) {
    const { searchParams } = new URL(request.url);

    const name = cleanParam(searchParams.get('name'), 'Tagdeer Libya', 70);
    const region = cleanParam(searchParams.get('region'), 'Libya', 40);
    const category = cleanParam(searchParams.get('category'), 'Verified Business', 40);
    const rawScore = searchParams.get('score');
    const parsedScore = rawScore !== null && rawScore !== '' ? Number(rawScore) : null;
    const score =
        parsedScore !== null && !Number.isNaN(parsedScore)
            ? Math.max(0, Math.min(100, Math.round(parsedScore)))
            : null;
    const votes = Math.max(0, parseInt(searchParams.get('votes') || '0', 10) || 0);

    const scoreColor =
        score === null ? '#38bdf8' : score >= 75 ? '#10b981' : score >= 50 ? '#f59e0b' : '#f43f5e';

    const badgeLabel = `${region} • ${category}`;
    const arabicFontData = await loadArabicFontIfNeeded(`${name} ${badgeLabel}`);
    const fontFamily = arabicFontData ? 'Cairo, sans-serif' : 'sans-serif';

    const options = {
        width: 1200,
        height: 630,
        ...(arabicFontData
            ? {
                  fonts: [
                      {
                          name: 'Cairo',
                          data: arabicFontData,
                          style: 'normal',
                          weight: 700,
                      },
                  ],
              }
            : {}),
    };

    return new ImageResponse(
        (
            <div
                style={{
                    width: '1200px',
                    height: '630px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    padding: '56px 64px',
                    background: 'linear-gradient(135deg, #0f172a 0%, #064e3b 100%)',
                    color: '#f8fafc',
                    fontFamily,
                }}
            >
                {/* Top Brand Row */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                        <div
                            style={{
                                width: '56px',
                                height: '56px',
                                borderRadius: '16px',
                                background: '#10b981',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '30px',
                                fontWeight: 700,
                                color: '#0f172a',
                            }}
                        >
                            T
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                            <span style={{ fontSize: '28px', fontWeight: 700, letterSpacing: '-0.5px' }}>
                                Tagdeer • LIBYA
                            </span>
                            <span style={{ fontSize: '18px', color: '#94a3b8' }}>
                                Verified Trust Ledger
                            </span>
                        </div>
                    </div>

                    <div
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            padding: '10px 22px',
                            borderRadius: '999px',
                            background: 'rgba(16, 185, 129, 0.16)',
                            border: '1px solid rgba(16, 185, 129, 0.4)',
                            fontSize: '20px',
                            fontWeight: 700,
                            color: '#6ee7b7',
                        }}
                    >
                        {badgeLabel}
                    </div>
                </div>

                {/* Main Business Name & Gader Index Badge */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '40px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', maxWidth: '760px' }}>
                        <span style={{ fontSize: '60px', fontWeight: 700, lineHeight: 1.2 }}>
                            {name}
                        </span>
                        <span style={{ fontSize: '26px', color: '#cbd5e1', marginTop: '18px' }}>
                            Give your Tagdeer and earn Gader rewards on tagdeer.app
                        </span>
                    </div>

                    <div
                        style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: '250px',
                            height: '250px',
                            borderRadius: '36px',
                            background: 'rgba(15, 23, 42, 0.78)',
                            border: `3px solid ${scoreColor}`,
                        }}
                    >
                        <span style={{ fontSize: '20px', color: '#94a3b8', fontWeight: 700 }}>
                            GADER INDEX
                        </span>
                        <span style={{ fontSize: '72px', fontWeight: 700, color: scoreColor, lineHeight: 1.1, marginTop: '8px' }}>
                            {score !== null ? `${score}%` : 'NEW'}
                        </span>
                        <span style={{ fontSize: '18px', color: '#cbd5e1', marginTop: '8px' }}>
                            {votes > 0 ? `${votes} Tagdeer logs` : 'Be the first to rate'}
                        </span>
                    </div>
                </div>

                {/* Footer */}
                <div
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        borderTop: '1px solid rgba(148, 163, 184, 0.25)',
                        paddingTop: '24px',
                        fontSize: '22px',
                        color: '#94a3b8',
                    }}
                >
                    <span>tagdeer.app</span>
                    <span style={{ color: '#6ee7b7', fontWeight: 700 }}>
                        Tripoli &amp; Benghazi Community Trust
                    </span>
                </div>
            </div>
        ),
        options
    );
}
