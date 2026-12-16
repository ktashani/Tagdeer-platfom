'use client';

import { useState, useEffect } from 'react';
import { useSupabase } from './useSupabase';
import { DEFAULT_VIP_THRESHOLDS } from '@/context/helpers/gamification';
import { DEFAULT_MIN_GADER_FOR_REWARDS, DEFAULT_POOL_COUPONS_PER_WEEK, parsePoolCouponsPerWeek } from '@/lib/couponEngine';
import { DEFAULT_COMMENT_BONUS, parseCommentBonus } from '@/lib/commentBonus';

/** platform_config.min_gader_for_rewards as a whole number, or the default. */
export function parseMinGader(value) {
    const n = Number(typeof value === 'string' ? value.replace(/"/g, '') : value);
    return Number.isFinite(n) && n >= 0 && value !== null && value !== '' ? Math.floor(n) : DEFAULT_MIN_GADER_FOR_REWARDS;
}

export function usePlatformConfig() {
    const { supabase } = useSupabase();
    const [config, setConfig] = useState({
        categories: [],
        regions: [],
        shieldPricing: { trust: 20, fatora: 50 },
        tierPricing: [],
        vipThresholds: DEFAULT_VIP_THRESHOLDS,
        minGaderForRewards: DEFAULT_MIN_GADER_FOR_REWARDS,
        poolCouponsPerWeekByTier: DEFAULT_POOL_COUPONS_PER_WEEK,
        commentBonus: DEFAULT_COMMENT_BONUS,
        // C: Tagdeer coupons are used by scanning the owner's Gader Pass, not by their code.
        couponScanOnly: true,
        adminRoles: ['super_admin', 'admin', 'assistant_admin', 'support_agent'],
        loading: true,
        error: null
    });

    // Provide a way for admin components to force a refresh after saving
    const [refreshTrigger, setRefreshTrigger] = useState(0);
    const refreshConfig = () => setRefreshTrigger(prev => prev + 1);

    useEffect(() => {
        if (!supabase) return;

        let isMounted = true;

        const fetchConfig = async () => {
            try {
                const { data, error } = await supabase.from('platform_config').select('*');

                if (error) {
                    throw error;
                }

                if (data && isMounted) {
                    // Map key-value pairs to the state object
                    const parsedConfig = data.reduce((acc, row) => {
                        if (row.key === 'shield_pricing') acc.shieldPricing = row.value;
                        if (row.key === 'tier_pricing') acc.tierPricing = row.value;
                        if (row.key === 'vip_thresholds') acc.vipThresholds = row.value;
                        if (row.key === 'categories') acc.categories = row.value;
                        if (row.key === 'regions') acc.regions = row.value;
                        if (row.key === 'admin_roles') acc.adminRoles = row.value;
                        if (row.key === 'min_gader_for_rewards') acc.minGaderForRewards = parseMinGader(row.value);
                        if (row.key === 'pool_coupons_per_week_by_tier') acc.poolCouponsPerWeekByTier = parsePoolCouponsPerWeek(row.value);
                        if (row.key === 'comment_bonus') acc.commentBonus = parseCommentBonus(row.value);
                        if (row.key === 'coupon_redeem_needs_pass') acc.couponScanOnly = String(row.value).replace(/"/g, '').toLowerCase() !== 'false';
                        return acc;
                    }, {});

                    setConfig(prev => ({
                        ...prev,
                        ...parsedConfig,
                        loading: false,
                        error: null
                    }));
                }
            } catch (err) {
                console.error("Failed to load platform config", err);
                if (isMounted) {
                    setConfig(prev => ({
                        ...prev,
                        loading: false,
                        error: err.message
                    }));
                }
            }
        };

        fetchConfig();

        return () => {
            isMounted = false;
        };
    }, [supabase, refreshTrigger]);

    return { ...config, refreshConfig };
}
