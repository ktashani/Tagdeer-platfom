/**
 * SEO & Structured Data helpers for Tagdeer Libya.
 * Builds Google-crawlable LocalBusiness JSON-LD (with Gader Index AggregateRating)
 * and safe serialization preventing </script> injection.
 */

export function getSiteUrl() {
    const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN || 'tagdeer.app';
    if (rootDomain.startsWith('http://') || rootDomain.startsWith('https://')) {
        return rootDomain.replace(/\/$/, '');
    }
    const protocol = rootDomain.includes('localhost') || rootDomain.includes('127.0.0.1') ? 'http' : 'https';
    return `${protocol}://${rootDomain.replace(/\/$/, '')}`;
}

export function buildStorefrontJsonLd({ slug, storefront, business, contacts = {}, gaderScore = null, totalVotes = 0 }) {
    const siteUrl = getSiteUrl();
    const canonicalUrl = `${siteUrl}/b/${slug}`;

    const sameAs = [];
    if (contacts.website) sameAs.push(contacts.website);
    if (contacts.instagram) sameAs.push(`https://instagram.com/${String(contacts.instagram).replace(/^@/, '')}`);
    if (contacts.facebook) {
        const fb = String(contacts.facebook);
        sameAs.push(fb.startsWith('http') ? fb : `https://facebook.com/${fb}`);
    }

    const jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'LocalBusiness',
        name: business?.name || storefront?.slug || 'Tagdeer Business',
        description:
            storefront?.description ||
            (business?.name ? `Discover verified Tagdeer evaluations for ${business.name} in ${business.region || 'Libya'}.` : undefined),
        image: storefront?.logo_url || storefront?.banner_url || undefined,
        url: canonicalUrl,
        address: {
            '@type': 'PostalAddress',
            addressLocality: business?.region || 'Tripoli',
            addressRegion: business?.region || 'Tripoli',
            addressCountry: 'LY',
        },
        ...(contacts.phone ? { telephone: contacts.phone } : {}),
        ...(sameAs.length > 0 ? { sameAs } : {}),
        ...(gaderScore != null && totalVotes > 0
            ? {
                  aggregateRating: {
                      '@type': 'AggregateRating',
                      ratingValue: Math.max(0, Math.min(100, Math.round(Number(gaderScore)))),
                      bestRating: 100,
                      worstRating: 0,
                      ratingCount: totalVotes,
                  },
              }
            : {}),
    };

    return jsonLd;
}

/**
 * Safely serializes JSON-LD so `</script>` sequences inside merchant text cannot break out of script tags.
 */
export function serializeJsonLd(data) {
    return JSON.stringify(data).replace(/</g, '\\u003c');
}
