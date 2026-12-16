'use client';

import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { useAuth } from './AuthProvider';

const BusinessDataContext = createContext();

/**
 * Routes that render server-side or do not consume the global 200-business directory.
 * Deferring the heavy directory fetch on these routes eliminates client waterfalls and
 * speeds up LCP / hydration on SEO landing pages (/b/[slug], /discover/[region], etc.).
 */
function shouldDeferDirectoryFetch(pathname) {
    if (!pathname) return false;
    if (pathname.startsWith('/b/')) return true;
    if (pathname.startsWith('/blog')) return true; // SSR editorial Libya Travel Journal
    if (pathname.startsWith('/guides')) return true; // SSR editorial Libya Guides
    if (pathname.startsWith('/discover/')) return true; // SSR city/category SEO hubs
    if (pathname.startsWith('/verify-user/')) return true;
    if (pathname.startsWith('/auth/')) return true;
    const staticRoutes = ['/about', '/terms', '/privacy', '/pricing', '/data-deletion', '/login'];
    return staticRoutes.some((r) => pathname === r || pathname.startsWith(`${r}/`));
}

export function BusinessDataProvider({ children }) {
    const { user, supabase } = useAuth();
    const pathname = usePathname() || '/';

    const [businesses, setBusinesses] = useState([]);
    const [isLoading, setIsLoading] = useState(() => !shouldDeferDirectoryFetch(pathname));
    const [hasCompletedFetch, setHasCompletedFetch] = useState(false);

    const loadedKeyRef = useRef(null);
    const hasDataRef = useRef(false);

    const ADMIN_ROLES = ['super_admin', 'admin', 'assistant_admin', 'support_agent'];
    const isAdmin = ADMIN_ROLES.includes(user?.role) || user?.userId === 'ADMIN-MOCK' || Boolean(user?.isDevBypass);
    // Stable key prevents redundant refetches when user transitions undefined → null or enriches non-role fields
    const effectiveUserId = user?.id || 'anon';
    const fetchKey = `${effectiveUserId}:${isAdmin ? 'admin' : 'public'}`;
    const deferred = shouldDeferDirectoryFetch(pathname);

    useEffect(() => {
        if (!supabase) return;

        // Do not kick off the global directory fetch while on SSR/static routes
        // unless we haven't fetched yet and the user navigates to a directory route.
        if (deferred) {
            if (!hasDataRef.current) setIsLoading(false);
            return;
        }

        // Skip redundant refetch if we already loaded data for this exact user/role key
        if (loadedKeyRef.current === fetchKey && hasDataRef.current) {
            setIsLoading(false);
            return;
        }

        let cancelled = false;

        const fetchBusinesses = async () => {
            // Stale-while-revalidate: never flash skeleton/empty state if we already have businesses on screen
            if (!hasDataRef.current) {
                setIsLoading(true);
            }
            try {
                let mainQuery = supabase
                    .from('businesses')
                    .select('*, logs(id, interaction_type, reason_text, created_at, helpful_votes, unhelpful_votes, fingerprint, profile_id, business_id), storefronts(slug, logo_url, status, seo_metadata)')
                    .order('created_at', { referencedTable: 'logs', ascending: false })
                    .limit(15, { referencedTable: 'logs' })
                    .limit(200);
                if (!isAdmin) {
                    mainQuery = mainQuery.eq('status', 'published');
                }

                let ownedQuery = null;
                let claimsQuery = null;
                if (!isAdmin && user?.id) {
                    ownedQuery = supabase.from('businesses')
                        .select('*, logs(id, interaction_type, reason_text, created_at, helpful_votes, unhelpful_votes, fingerprint, profile_id, business_id), storefronts(slug, logo_url, status, seo_metadata)')
                        .eq('claimed_by', user.id)
                        .neq('status', 'published');
                    claimsQuery = supabase.from('business_claims')
                        .select('business_id')
                        .eq('user_id', user.id);
                }

                // Execute primary queries in parallel (no waterfall)
                // F2: businesses with a public promotion running. A failure here
                // only hides the mark, never the list.
                const promotionsQuery = typeof supabase.rpc === 'function'
                    ? Promise.resolve(supabase.rpc('businesses_with_public_promotions')).catch(() => ({ data: [] }))
                    : Promise.resolve({ data: [] });

                const [mainRes, couponsRes, ribbonsRes, ownedRes, claimsRes, promotionsRes] = await Promise.all([
                    mainQuery,
                    supabase.from('merchant_coupons').select('business_id').eq('status', 'active'),
                    supabase.from('business_ribbons').select('*').eq('is_active', true),
                    ownedQuery ? ownedQuery : Promise.resolve({ data: [] }),
                    claimsQuery ? claimsQuery : Promise.resolve({ data: [] }),
                    promotionsQuery,
                ]);

                if (cancelled) return;

                if (mainRes.error) {
                    console.error('Supabase businesses fetch failed:', mainRes.error);
                    if (!hasDataRef.current) setBusinesses([]);
                    setIsLoading(false);
                    return;
                }

                const data = mainRes.data || [];
                const coupons = couponsRes.data || [];
                const ribbons = ribbonsRes.data || [];
                const ownedData = ownedRes.data || [];
                const claimRows = claimsRes.data || [];

                const activeCouponBizIds = new Set(coupons.map(c => c.business_id));
                // SETOF uuid comes back as plain ids.
                const promotionBizIds = new Set((promotionsRes?.data || []).map(r => (typeof r === 'string' ? r : r?.businesses_with_public_promotions || r?.id)).filter(Boolean));
                const nowMs = Date.now();
                const ribbonsMap = {};
                ribbons.forEach(r => {
                    if (!r.expires_at || new Date(r.expires_at).getTime() > nowMs) {
                        if (!ribbonsMap[r.business_id]) ribbonsMap[r.business_id] = r;
                    }
                });

                let claimInitiatedData = [];
                if (claimRows.length > 0) {
                    const claimBizIds = claimRows.map(c => c.business_id);
                    const existingIds = new Set([
                        ...data.map(b => b.id),
                        ...ownedData.map(b => b.id)
                    ]);
                    const missingIds = claimBizIds.filter(id => !existingIds.has(id));

                    if (missingIds.length > 0) {
                        try {
                            const { data: claimBiz } = await supabase
                                .from('businesses')
                                .select('*, logs(id, interaction_type, reason_text, created_at, helpful_votes, unhelpful_votes, fingerprint, profile_id, business_id), storefronts(slug, logo_url, status, seo_metadata)')
                                .in('id', missingIds);
                            claimInitiatedData = claimBiz || [];
                        } catch (e) {
                            console.warn('[BusinessDataProvider] Failed to fetch claim-initiated businesses:', e);
                        }
                    }
                }

                if (cancelled) return;

                const mergedData = [...data, ...ownedData, ...claimInitiatedData];

                const formattedData = mergedData.map(b => {
                    const rawLogs = b.logs || [];
                    const derivedRecommends = rawLogs.filter(i => i.interaction_type === 'recommend').length;
                    const derivedComplains = rawLogs.filter(i => i.interaction_type === 'complain').length;
                    const storefrontObj = (Array.isArray(b.storefronts) ? b.storefronts[0] : b.storefronts) || null;
                    const seoMeta = storefrontObj?.seo_metadata || {};

                    return {
                        id: b.id,
                        name: b.name,
                        englishName: seoMeta.english_name || null,
                        region: b.region,
                        neighborhood: b.neighborhood || null,
                        neighborhoodAr: seoMeta.neighborhood_ar || b.neighborhood || null,
                        neighborhoodEn: seoMeta.neighborhood_en || null,
                        category: b.category,
                        description: b.description || null,
                        phone: b.phone || null,
                        whatsapp: b.whatsapp || null,
                        instagram: b.instagram || null,
                        facebook: b.facebook || null,
                        website: b.website || null,
                        google_maps_url: b.google_maps_url || null,
                        logo_url: b.logo_url || null,
                        hasActiveDiscount: activeCouponBizIds.has(b.id),
                        hasPromotion: promotionBizIds.has(b.id),
                        recommends: b.recommends ?? derivedRecommends,
                        complains: b.complains ?? derivedComplains,
                        shadow_score: b.shadow_score,
                        display_score: b.display_score,
                        isShielded: b.is_shielded,
                        isClaimed: !!b.claimed_by,
                        owner_id: b.claimed_by,
                        shield_level: b.shield_level || 0,
                        source: b.source,
                        status: b.status || 'published',
                        external_url: b.external_url,
                        promotion_multiplier: b.promotion_multiplier || 0,
                        storefront: storefrontObj,
                        activeRibbon: ribbonsMap[b.id] || null,
                        logs: rawLogs
                            .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
                            .map(log => ({
                                id: log.id,
                                type: log.interaction_type,
                                text: log.reason_text || (log.interaction_type === 'recommend' ? 'User recommended' : 'User complained'),
                                date: new Date(log.created_at).toLocaleDateString('ar-LY'),
                                created_at: log.created_at,
                                is_verified: !!log.profile_id,
                                helpful_votes: log.helpful_votes || 0,
                                unhelpful_votes: log.unhelpful_votes || 0,
                                fingerprint: log.fingerprint,
                                profile_id: log.profile_id
                            })),
                        last_activity: rawLogs.length > 0
                            ? Math.max(...rawLogs.map(l => new Date(l.created_at).getTime()))
                            : new Date(b.created_at).getTime()
                    };
                });

                formattedData.sort((a, b) => (b.last_activity || 0) - (a.last_activity || 0));

                loadedKeyRef.current = fetchKey;
                hasDataRef.current = true;
                setBusinesses(formattedData);
            } catch (err) {
                console.error('[BusinessDataProvider] Fetch error:', err);
                if (!hasDataRef.current) setBusinesses([]);
            } finally {
                if (!cancelled) {
                    setHasCompletedFetch(true);
                    setIsLoading(false);
                }
            }
        };

        fetchBusinesses();

        return () => {
            cancelled = true;
        };
    }, [supabase, fetchKey, deferred, isAdmin, user?.id]);

    // Scope Realtime subscriptions to authenticated sessions on active directory routes only
    useEffect(() => {
        if (!supabase || !user?.id || user?.isDevBypass || deferred) return;

        const channel = supabase
            .channel('public:businesses')
            .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'businesses' }, (payload) => {
                const updatedBusiness = payload.new;
                setBusinesses(prev => prev.map(b =>
                    b.id === updatedBusiness.id
                        ? {
                            ...b,
                            name: updatedBusiness.name,
                            neighborhood: updatedBusiness.neighborhood ?? b.neighborhood,
                            neighborhoodAr: updatedBusiness.neighborhood ?? b.neighborhoodAr,
                            isClaimed: !!updatedBusiness.claimed_by,
                            owner_id: updatedBusiness.claimed_by,
                            isShielded: updatedBusiness.is_shielded,
                            shield_level: updatedBusiness.shield_level || 0,
                            status: updatedBusiness.status || 'published',
                            restriction_reason: updatedBusiness.restriction_reason,
                            recommends: updatedBusiness.recommends ?? b.recommends,
                            complains: updatedBusiness.complains ?? b.complains,
                            shadow_score: updatedBusiness.shadow_score,
                            display_score: updatedBusiness.display_score
                        }
                        : b
                ));
            })
            .subscribe();

        const logChannel = supabase
            .channel('public:logs')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'logs' }, (payload) => {
                if (payload.eventType === 'UPDATE') {
                    const updatedLog = payload.new;
                    setBusinesses(prev => prev.map(b => ({
                        ...b,
                        logs: b.logs.map(log => log.id === updatedLog.id ? {
                            ...log,
                            helpful_votes: updatedLog.helpful_votes,
                            unhelpful_votes: updatedLog.unhelpful_votes
                        } : log)
                    })));
                } else if (payload.eventType === 'INSERT') {
                    const newLog = payload.new;
                    setBusinesses(prev => {
                        const updated = prev.map(b => {
                            if (b.id === newLog.business_id) {
                                if (b.logs.some(l => l.id === newLog.id)) return b;
                                return {
                                    ...b,
                                    last_activity: new Date(newLog.created_at).getTime(),
                                    logs: [
                                        {
                                            id: newLog.id,
                                            type: newLog.interaction_type,
                                            text: newLog.reason_text || (newLog.interaction_type === 'recommend' ? 'User recommended' : 'User complained'),
                                            date: new Date(newLog.created_at).toLocaleDateString('ar-LY'),
                                            created_at: newLog.created_at,
                                            is_verified: !!newLog.profile_id,
                                            helpful_votes: newLog.helpful_votes || 0,
                                            unhelpful_votes: newLog.unhelpful_votes || 0,
                                            fingerprint: newLog.fingerprint,
                                            profile_id: newLog.profile_id
                                        },
                                        ...b.logs
                                    ]
                                };
                            }
                            return b;
                        });
                        return updated.sort((a, b) => (b.last_activity || 0) - (a.last_activity || 0));
                    });
                }
            })
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
            supabase.removeChannel(logChannel);
        };
    }, [supabase, user?.id, user?.isDevBypass, deferred]);

    // Prevent any single-frame empty-state flash when navigating from an SSR route (e.g. /b/[slug]) to /discover
    const effectiveIsLoading = isLoading || (!deferred && !hasCompletedFetch && Boolean(supabase));

    return (
        <BusinessDataContext.Provider value={{ businesses, setBusinesses, isLoading: effectiveIsLoading }}>
            {children}
        </BusinessDataContext.Provider>
    );
}

export const useBusinessData = () => useContext(BusinessDataContext);
