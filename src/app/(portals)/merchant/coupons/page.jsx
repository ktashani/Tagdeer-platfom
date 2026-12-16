"use client";

import { useState, useRef } from 'react';
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Plus, Gift, QrCode, Sparkles, MessageCircle, Play, Pause, Trash2, Edit, Upload, FileUp, Archive } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from "@/components/ui/dialog";
import { useTagdeer } from '@/context/TagdeerContext';
import { usePlatformConfig } from '@/hooks/usePlatformConfig';
import { useActiveBusiness } from '@/context/providers/ActiveBusinessProvider';
import { useEffect } from 'react';
import Pagination from '@/components/ui/PaginationNav';
import { SkeletonCardGrid } from '@/components/ui/SkeletonLoaders';
import LoyaltyCouponsPlaybook from '@/components/merchant/LoyaltyCouponsPlaybook';
import { clampValidityDays } from '@/lib/gaderPass';
import { usePathname } from 'next/navigation';
import CampaignChannelTabs from '@/components/merchant/CampaignChannelTabs';
import ProgramMechanicPicker from '@/components/merchant/ProgramMechanicPicker';
import PromotionCodeEditor from '@/components/merchant/PromotionCodeEditor';
import ProgramTemplatePicker from '@/components/merchant/ProgramTemplatePicker';
import { applyTemplate, campaignCostLine } from '@/lib/programTemplates';
import { rulesForFamily, ruleWithinFamily, familyOfRule, summarizeRedemptions, totalRedemptions } from '@/lib/campaignChannels';
import { canHavePublicCode, promotionCodeProblem, normalizePromotionCode } from '@/lib/promotionCodes';
import { PERK_TIERS, DEFAULT_RULES, mechanicLabel, mechanicsForRule, buildRules, validateProgram, describeRules } from '@/lib/loyaltyMechanics';
import { parseCodeFile, stockByProgram } from '@/lib/importedCodes';
import { GIFT_VOUCHER_VALIDITY_DAYS, giftVoucherError, giftVoucherTerms, giftVoucherLabel } from '@/lib/giftVouchers';
import ImportedCodesStock from '@/components/merchant/ImportedCodesStock';
import TillCodesDialog from '@/components/merchant/TillCodesDialog';
import RejectedCodesList from '@/components/merchant/RejectedCodesList';
import OdooConnectionDialog from '@/components/merchant/OdooConnectionDialog';
import { callOdooSync, isEnterprise } from '@/lib/odooConnection';

export default function CouponCommandCenter() {
    const { user, supabase, showToast, lang } = useTagdeer();
    const { minGaderForRewards } = usePlatformConfig();
    const isRTL = lang === 'ar';
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    // Only the first load replaces the page with a skeleton; tab and page changes keep the layout.
    const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
    // Each fetch gets a number; answers to an older fetch (e.g. after a quick tab switch) are dropped.
    const latestRequest = useRef(0);
    const [currentPage, setCurrentPage] = useState(1);
    const [totalCount, setTotalCount] = useState(0);
    const [merchantTier, setMerchantTier] = useState('Free');
    const [activeCampaignCount, setActiveCampaignCount] = useState(0);
    const [channelCounts, setChannelCounts] = useState({ pool: 0, walkIn: 0, apology: 0 });
    // P2: campaigns are shown by family — 'grow' (community pool) or 'counter' (walk-in + apology).
    const [activeTab, setActiveTab] = useState('grow');
    const [redemptionSummary, setRedemptionSummary] = useState({});
    const allowedRules = rulesForFamily(activeTab);
    const pathname = usePathname();
    const portalBase = pathname?.startsWith('/merchant') ? '/merchant' : '';
    const PAGE_SIZE = 8;

    const isFreeTier = String(merchantTier || 'Free').toLowerCase() === 'free';
    
    // Import state
    const [isImportOpen, setIsImportOpen] = useState(false);
    const [importFile, setImportFile] = useState(null);
    const [parsedCodes, setParsedCodes] = useState([]);
    // P5: what the server would leave out of the file, and why; and the merchant's choice on expired codes.
    const [importCheck, setImportCheck] = useState(null);
    const [returnExpiredCodes, setReturnExpiredCodes] = useState(false);
    const [codeStock, setCodeStock] = useState({});
    // P6: campaigns that take their codes from the merchant's Odoo.
    const [importFrom, setImportFrom] = useState('file');
    const [odooLink, setOdooLink] = useState(null);

    const { activeBusiness: myBusiness, myBusinesses, selectedBusinessId, setSelectedBusinessId } = useActiveBusiness();

    const initialCouponState = {
        title: '',
        targetTier: 'ALL',
        offerType: 'percentage', // percentage, fixed, free_item
        value: '',
        itemName: '',
        quantity: '25',
        distributionRule: 'PUBLIC_POOL', // PUBLIC_POOL, VIP_SCAN, RESOLUTION_ONLY
        // P4: how the program works. Coupon is the classic one-off wallet coupon.
        mechanic: 'coupon',
        rules: { ...DEFAULT_RULES.promotion, ...DEFAULT_RULES.buy_x_get_y, ...DEFAULT_RULES.stamp_card },
        validityDays: '14', // days a wallet coupon stays valid after it is issued (3–90)
        publicCode: '', // F2: optional code anyone can see, walk-in promotions only
        giftVoucher: false, // V1: a fixed LYD value for one visit, the rest is lost
        expiryDate: new Date(new Date().setMonth(new Date().getMonth() + 1)).toISOString().split('T')[0]
    };

    const [newCoupon, setNewCoupon] = useState(initialCouponState);
    // F2: public promotion code and its use count per program id.
    const [promotionCodes, setPromotionCodes] = useState({});
    // L1e: the template that last filled the create form, if any.
    const [appliedTemplateId, setAppliedTemplateId] = useState(null);
    const [editingCampaign, setEditingCampaign] = useState(null);

    const [campaigns, setCampaigns] = useState([]);

    const fetchCampaigns = async (page = currentPage, family = activeTab) => {
        if (!supabase || !myBusiness) return;
        const requestId = ++latestRequest.current;
        const isStale = () => requestId !== latestRequest.current;
        setIsLoading(true);
        try {
            const from = (page - 1) * PAGE_SIZE;
            const to = from + PAGE_SIZE - 1;

            const { data, count, error } = await supabase
                .from('merchant_coupons')
                .select('*', { count: 'exact' })
                .eq('business_id', myBusiness.id)
                .in('distribution_rule', rulesForFamily(family))
                .order('created_at', { ascending: false })
                .range(from, to);

            if (error) throw error;
            if (isStale()) return;

            if (data) {
                const mapped = data.map(c => ({
                    id: c.id,
                    businessId: c.business_id,
                    title: c.title,
                    targetTier: c.target_tier,
                    type: c.offer_type,
                    value: c.discount_value,
                    itemName: c.item_name,
                    rule: c.distribution_rule,
                    total: c.initial_quantity,
                    claimed: c.claimed_count || 0,
                    status: c.status,
                    validityDays: c.validity_days,
                    mechanic: c.mechanic || 'coupon',
                    rules: c.rules || {},
                    source: c.source || null,
                    expiry: new Date(c.expiry_date).toISOString().split('T')[0]
                }));
                setCampaigns(mapped);
                setTotalCount(count || 0);

                // F2: codes anyone can see, for walk-in promotions.
                if (mapped.some(c => c.mechanic === 'promotion' && c.rule === 'VIP_SCAN')) {
                    const res = await supabase.rpc('promotion_codes_for_business', { p_business_id: myBusiness.id });
                    if (isStale()) return;
                    const byProgram = {};
                    (res?.data || []).forEach(r => { byProgram[r.program_id] = r; });
                    setPromotionCodes(byProgram);
                } else {
                    setPromotionCodes({});
                }

                // P5: stock counts for campaigns of imported codes.
                if (mapped.some(c => c.source === 'merchant_import')) {
                    const res = await supabase.rpc('program_code_stock', { p_business_id: myBusiness.id });
                    if (isStale()) return;
                    setCodeStock(stockByProgram(res?.data));
                } else {
                    setCodeStock({});
                }

                // Redemptions come from the append-only log (P1), one row per used coupon.
                const ids = mapped.map(c => c.id);
                if (ids.length > 0) {
                    const { data: events } = await supabase
                        .from('redemption_events')
                        .select('program_id, gader_awarded')
                        .in('program_id', ids);
                    if (isStale()) return;
                    setRedemptionSummary(summarizeRedemptions(events));
                } else {
                    setRedemptionSummary({});
                }
            }

            // Fetch active campaign count across all pages + merchant subscription tier for live guardrails
            const [{ data: activeRows }, { data: subRow }] = await Promise.all([
                supabase
                    .from('merchant_coupons')
                    .select('id, distribution_rule')
                    .eq('business_id', myBusiness.id)
                    .eq('status', 'active'),
                user?.id
                    ? supabase
                          .from('subscriptions')
                          .select('tier')
                          .eq('profile_id', user.id)
                          .in('status', ['Active', 'Expiring Soon', 'Grace Period'])
                          .order('created_at', { ascending: false })
                          .limit(1)
                          .maybeSingle()
                    : Promise.resolve({ data: null }),
            ]);
            if (isStale()) return;
            const rows = activeRows || [];
            setActiveCampaignCount(rows.length);
            setChannelCounts({
                pool: rows.filter(r => r.distribution_rule === 'PUBLIC_POOL').length,
                walkIn: rows.filter(r => r.distribution_rule === 'VIP_SCAN').length,
                apology: rows.filter(r => r.distribution_rule === 'RESOLUTION_ONLY').length,
            });
            setMerchantTier(subRow?.tier || 'Free');
        } catch (err) {
            console.error("Failed to fetch campaigns:", err);
            showToast("Failed to fetch campaigns", "error");
        } finally {
            if (!isStale()) {
                setIsLoading(false);
                setHasLoadedOnce(true);
            }
        }
    };

    useEffect(() => {
        if (!user || !supabase || !myBusiness) {
            setIsLoading(false);
            return;
        }
        fetchCampaigns(currentPage, activeTab);
    }, [user, supabase, myBusiness, currentPage, activeTab]);

    const changeTab = (family) => {
        if (family === activeTab) return;
        setActiveTab(family);
        setCurrentPage(1);
    };

    // Opening a create/import form starts on a channel that belongs to the current tab.
    const openForm = (setOpen) => (open) => {
        if (open) {
            setNewCoupon(prev => ({ ...prev, distributionRule: ruleWithinFamily(prev.distributionRule, activeTab) }));
            setAppliedTemplateId(null);
        }
        setOpen(open);
    };

    const getStatusBadge = (status) => {
        switch (status) {
            case 'active': return <Badge className="bg-emerald-500 hover:bg-emerald-600">Active</Badge>;
            case 'paused': return <Badge variant="secondary" className="bg-amber-100 text-amber-800">Paused</Badge>;
            case 'exhausted': return <Badge variant="destructive">Exhausted</Badge>;
            case 'expired': return <Badge variant="outline" className="text-slate-500">Expired</Badge>;
            case 'archived': return <Badge variant="outline" className="text-slate-400">Archived</Badge>;
            default: return null;
        }
    };

    const getRuleIcon = (rule) => {
        switch (rule) {
            case 'PUBLIC_POOL': return <Sparkles className="w-4 h-4 text-indigo-500" />;
            case 'VIP_SCAN': return <QrCode className="w-4 h-4 text-emerald-600" />;
            case 'RESOLUTION_ONLY': return <MessageCircle className="w-4 h-4 text-emerald-500" />;
            default: return <Gift className="w-4 h-4" />;
        }
    };

    const getRuleName = (rule) => {
        switch (rule) {
            case 'PUBLIC_POOL':
                return isRTL ? 'صندوق اكتشاف المجتمع (جذب زوار جدد)' : 'Community Discovery Pool (New Visitors)';
            case 'VIP_SCAN':
                return isRTL ? 'منح مباشر بمسح بطاقة القَدْر' : 'In-Store Digital Gader Card Grant';
            case 'RESOLUTION_ONLY':
                return isRTL ? 'كوبون اعتذار خاص (صندوق الحلول)' : 'Private Service Recovery (Inbox Only)';
            default:
                return rule;
        }
    };

    const formatOfferTitle = (campaign) => {
        if (campaign.title) return campaign.title;
        if (campaign.type === 'percentage') return `${campaign.value}% OFF`;
        if (campaign.type === 'fixed') return `${campaign.value} LYD OFF`;
        if (campaign.type === 'free_item') return `FREE: ${campaign.itemName}`;
        return 'Offer';
    };

    const handleCreateCoupon = async (e) => {
        e.preventDefault();

        if (!supabase || !myBusiness || !user) {
            showToast("Error: No business claimed or db missing");
            return;
        }

        const qty = parseInt(newCoupon.quantity) || (isFreeTier ? 25 : 50);
        const effectiveTier = isFreeTier ? 'ALL' : newCoupon.targetTier;
        const discountVal = parseFloat(newCoupon.value) || null;
        const rule = ruleWithinFamily(newCoupon.distributionRule, activeTab);
        const mechanic = mechanicsForRule(rule).includes(newCoupon.mechanic) ? newCoupon.mechanic : 'coupon';
        const baseRules = buildRules(mechanic, newCoupon.rules, { walkIn: rule === 'VIP_SCAN' });
        // V1: a gift voucher is a fixed-value coupon marked in its rules.
        const isGift = newCoupon.giftVoucher && newCoupon.offerType === 'fixed' && mechanic === 'coupon';
        if (isGift) {
            const giftProblem = giftVoucherError({ offerType: newCoupon.offerType, mechanic, value: newCoupon.value });
            if (giftProblem) {
                showToast(giftProblem);
                return;
            }
        }
        const programRules = isGift ? { ...baseRules, gift_voucher: true } : baseRules;
        const programTier = mechanic === 'tier_perk' && !PERK_TIERS.includes(effectiveTier) ? 'GOLD_ONLY' : effectiveTier;

        const problem = validateProgram({ mechanic, distributionRule: rule, rules: programRules, targetTier: programTier, expiryDate: newCoupon.expiryDate });
        if (problem) {
            showToast(problem);
            return;
        }

        // F2: a code anyone can see, only on walk-in promotions.
        const publicCode = canHavePublicCode(mechanic, rule) ? normalizePromotionCode(newCoupon.publicCode) : '';
        const codeProblem = promotionCodeProblem(publicCode, { firstVisitOnly: programRules?.first_visit_only === true, targetTier: programTier, lang: isRTL ? 'ar' : 'en' });
        if (codeProblem) {
            showToast(codeProblem);
            return;
        }

        // Tier Checks via RPC (passes quantity + target_tier + distribution_rule + mechanic)
        const { data: tierCheck, error: tierError } = await supabase.rpc('enforce_subscription_campaign_limits', {
            p_business_id: myBusiness.id,
            p_quantity: qty,
            p_target_tier: programTier,
            p_distribution_rule: rule,
            p_mechanic: mechanic,
        });

        if (tierError) {
            console.error("Tier Check Failed:", tierError);
            showToast(isRTL ? "حدث خطأ أثناء التحقق من حدود الباقة." : "Error checking subscription limits.");
            return;
        }

        if (tierCheck && !tierCheck.success) {
            showToast(tierCheck.error);
            return;
        }

        const { data, error } = await supabase.from('merchant_coupons').insert([{
            business_id: myBusiness.id,
            created_by: user.id,
            title: newCoupon.title || null,
            target_tier: programTier,
            offer_type: newCoupon.offerType,
            discount_value: discountVal,
            item_name: newCoupon.itemName || null,
            initial_quantity: qty,
            remaining_quantity: qty,
            claimed_count: 0,
            distribution_rule: rule,
            mechanic,
            rules: programRules,
            validity_days: clampValidityDays(newCoupon.validityDays),
            expiry_date: new Date(newCoupon.expiryDate).toISOString()
        }]).select().single();

        if (error) {
            console.error("Failed to create coupon:", error);
            showToast(error.message || (isRTL ? "تعذر إطلاق الحملة" : "Failed to create campaign"));
            return;
        }

        if (data && publicCode) {
            const { data: codeResult, error: codeError } = await supabase.rpc('set_promotion_code', { p_program_id: data.id, p_code: publicCode });
            if (codeError || !codeResult?.success) {
                const taken = codeResult?.error_code === 'code_taken';
                showToast(isRTL
                    ? (taken ? 'أُطلق العرض، لكن هذا الرمز مستخدم في عرض آخر لديك. أضف رمزاً آخر من بطاقة العرض.' : 'أُطلق العرض، لكن تعذر حفظ الرمز. أضفه من بطاقة العرض.')
                    : (taken ? 'The promotion is live, but you already use that code on another promotion. Add another code from its card.' : 'The promotion is live, but the code could not be saved. Add it from its card.'));
            }
        }

        if (data) {
            setCurrentPage(1);
            fetchCampaigns(1);
            showToast("Campaign launched successfully!");
        }

        setIsCreateOpen(false);
        setNewCoupon(initialCouponState);
        setAppliedTemplateId(null);
    };

    const handleFileUpload = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        setImportFile(file);
        setImportCheck(null);
        const reader = new FileReader();
        reader.onload = async (event) => {
            // TXT with one code per line, or CSV with the code in the first column.
            const codes = parseCodeFile(event.target.result);
            setParsedCodes(codes);
            if (codes.length === 0 || !supabase || !myBusiness) return;
            // P5: the server says which codes it would leave out, and why.
            const res = await supabase.rpc('check_import_codes', { p_business_id: myBusiness.id, p_codes: codes });
            const check = res?.data;
            if (check?.success) {
                setImportCheck(check);
                setNewCoupon(prev => ({ ...prev, quantity: String(check.ok_count) }));
            } else {
                setNewCoupon(prev => ({ ...prev, quantity: String(new Set(codes).size) }));
            }
        };
        reader.readAsText(file);
    };

    const loadOdooLink = async () => {
        setOdooLink(null);
        if (!supabase || !myBusiness || !isEnterprise(merchantTier)) return;
        const res = await supabase.rpc('odoo_connection_status', { p_business_id: myBusiness.id });
        const st = res?.data;
        if (!st?.success || !st.connected || !st.program_id) return;
        // An Odoo program feeds one open campaign at a time.
        setOdooLink({ ...st, available: null, busyCampaign: Boolean(st.campaign && st.campaign.status !== 'expired') });
    };

    const chooseImportFrom = async (from) => {
        setImportFrom(from);
        if (from !== 'odoo' || !odooLink || odooLink.available !== null) return;
        const preview = await callOdooSync(supabase, myBusiness.id, 'preview');
        setOdooLink(prev => prev ? { ...prev, available: preview.success ? Number(preview.available) || 0 : 0, previewError: preview.success ? null : preview.error } : prev);
    };

    const handleImportFromOdoo = async () => {
        if (!supabase || !myBusiness || !user || !odooLink) return;
        const available = Number(odooLink.available) || 0;
        if (available === 0) {
            showToast(isRTL ? 'لا توجد كوبونات غير مستخدمة في برنامج Odoo.' : 'The Odoo program has no unused coupons to give out.');
            return;
        }
        const effectiveTier = isFreeTier ? 'ALL' : newCoupon.targetTier;
        const rule = ruleWithinFamily(newCoupon.distributionRule, activeTab);
        const { data: tierCheck, error: tierError } = await supabase.rpc('enforce_subscription_campaign_limits', {
            p_business_id: myBusiness.id,
            p_quantity: available,
            p_target_tier: effectiveTier,
            p_distribution_rule: rule,
        });
        if (tierError || (tierCheck && !tierCheck.success)) {
            showToast(tierError ? "Error checking limits." : tierCheck.error);
            return;
        }
        const { error } = await supabase.from('merchant_coupons').insert([{
            business_id: myBusiness.id,
            created_by: user.id,
            title: newCoupon.title || null,
            target_tier: effectiveTier,
            offer_type: newCoupon.offerType,
            discount_value: parseFloat(newCoupon.value) || null,
            item_name: newCoupon.itemName || null,
            initial_quantity: available,
            remaining_quantity: available,
            claimed_count: 0,
            distribution_rule: rule,
            validity_days: clampValidityDays(newCoupon.validityDays),
            expiry_date: new Date(newCoupon.expiryDate).toISOString(),
            source: 'merchant_import',
            odoo_integration_id: odooLink.integration_id,
            return_expired_codes: false,
        }]);
        if (error) {
            console.error("Failed to start the Odoo campaign:", error);
            showToast(error.message || "Failed to start the campaign");
            return;
        }
        // The first sync stocks the codes; later ones run every 15 minutes.
        const out = await callOdooSync(supabase, myBusiness.id, 'sync');
        showToast(out.success
            ? (isRTL ? `بدأت الحملة بـ ${out.stocked} كوبون من Odoo` : `Campaign started with ${out.stocked} coupons from Odoo`)
            : (isRTL ? 'بدأت الحملة. ستُضاف الأكواد في المزامنة التالية.' : 'Campaign started. The codes will be added on the next sync.'));
        setCurrentPage(1);
        fetchCampaigns(1);
        setIsImportOpen(false);
        setNewCoupon(initialCouponState);
        setImportFrom('file');
        setOdooLink(null);
    };

    const handleImportCoupon = async (e) => {
        e.preventDefault();
        if (importFrom === 'odoo') {
            await handleImportFromOdoo();
            return;
        }

        if (parsedCodes.length === 0 || importCheck?.ok_count === 0) {
            showToast(isRTL ? "لا توجد أكواد صالحة في الملف." : "No valid codes found in file.");
            return;
        }

        if (!supabase || !myBusiness || !user) return;

        // Only codes that can be used count; the database stocks exactly these.
        const qty = importCheck ? importCheck.ok_count : new Set(parsedCodes).size;
        const effectiveTier = isFreeTier ? 'ALL' : newCoupon.targetTier;
        const discountVal = parseFloat(newCoupon.value) || null;
        const rule = ruleWithinFamily(newCoupon.distributionRule, activeTab);

        // Tier Checks via RPC
        const { data: tierCheck, error: tierError } = await supabase.rpc('enforce_subscription_campaign_limits', {
            p_business_id: myBusiness.id,
            p_quantity: qty,
            p_target_tier: effectiveTier,
            p_distribution_rule: rule,
        });

        if (tierError || (tierCheck && !tierCheck.success)) {
            showToast(tierError ? "Error checking limits." : tierCheck.error);
            return;
        }

        const { data, error } = await supabase.from('merchant_coupons').insert([{
            business_id: myBusiness.id,
            created_by: user.id,
            title: newCoupon.title || null,
            target_tier: effectiveTier,
            offer_type: newCoupon.offerType,
            discount_value: discountVal,
            item_name: newCoupon.itemName || null,
            initial_quantity: qty,
            remaining_quantity: qty,
            claimed_count: 0,
            distribution_rule: rule,
            validity_days: clampValidityDays(newCoupon.validityDays),
            expiry_date: new Date(newCoupon.expiryDate).toISOString(),
            source: 'merchant_import',
            imported_codes: parsedCodes,
            return_expired_codes: returnExpiredCodes
        }]).select().single();

        if (error) {
            console.error("Failed to import campaign:", error);
            showToast(error.message || "Failed to import codes");
            return;
        }

        if (data) {
            setCurrentPage(1);
            fetchCampaigns(1);
            showToast(isRTL ? `تم استيراد ${data.initial_quantity ?? qty} كود` : `Imported ${data.initial_quantity ?? qty} codes successfully!`);
        }

        setIsImportOpen(false);
        setNewCoupon(initialCouponState);
        setImportFile(null);
        setParsedCodes([]);
        setImportCheck(null);
        setReturnExpiredCodes(false);
    };

    const handleEditCampaignSubmit = async (e) => {
        e.preventDefault();

        const isImported = editingCampaign.source === 'merchant_import';
        const qty = isImported ? editingCampaign.total : (parseInt(editingCampaign.total) || 50);
        const discountVal = parseFloat(editingCampaign.value) || null;

        // Ensure initial_quantity is not decreased below claimed_count
        if (qty < editingCampaign.claimed) {
            showToast("Cannot decrease quantity below already claimed count.");
            return;
        }

        const updates = {
            title: editingCampaign.title || null,
            target_tier: editingCampaign.targetTier,
            ...(isImported ? {} : { initial_quantity: qty }),
            // A campaign can move between channels of its own family only (D-01).
            distribution_rule: ruleWithinFamily(editingCampaign.rule, familyOfRule(editingCampaign.originalRule || editingCampaign.rule)),
            expiry_date: new Date(editingCampaign.expiry).toISOString()
        };

        // If inactive, allow modifying offer details. Trigger enforces this too.
        if (editingCampaign.status !== 'active') {
            updates.offer_type = editingCampaign.type;
            updates.discount_value = discountVal;
            updates.item_name = editingCampaign.itemName || null;
        }

        const { error } = await supabase.from('merchant_coupons')
            .update(updates)
            .eq('id', editingCampaign.id);

        if (error) {
            console.error("Failed to update campaign:", error);
            showToast(error.message || "Failed to update campaign");
            return;
        }

        // Optimistic update
        setCampaigns(prev => prev.map(c => c.id === editingCampaign.id ? { ...c, ...editingCampaign } : c));
        fetchCampaigns(currentPage);
        showToast("Campaign updated!");
        setIsEditOpen(false);
    }

    const toggleStatus = async (id, currentStatus) => {
        if (!supabase) return;
        const nextStatus = currentStatus === 'active' ? 'paused' : 'active';

        // Re-check tier campaign limits before resuming a paused campaign
        if (nextStatus === 'active' && myBusiness?.id) {
            const target = campaigns.find(c => c.id === id);
            const { data: tierCheck, error: tierError } = await supabase.rpc('enforce_subscription_campaign_limits', {
                p_business_id: myBusiness.id,
                p_quantity: target?.total || null,
                p_target_tier: target?.targetTier || null,
                p_distribution_rule: target?.rule || null,
            });
            if (tierError || (tierCheck && !tierCheck.success)) {
                showToast(tierError ? "Error checking limits." : tierCheck.error);
                return;
            }
        }

        // Optimistic UI update
        setCampaigns(prev => prev.map(c => c.id === id ? { ...c, status: nextStatus } : c));

        const { error } = await supabase.from('merchant_coupons').update({ status: nextStatus }).eq('id', id);
        if (error) {
            console.error("Failed to toggle status:", error);
            showToast(error.message || "Failed to toggle campaign status", "error");
        } else {
            showToast(`Campaign ${nextStatus}`);
        }
        fetchCampaigns(currentPage);
    };

    // Campaigns that already issued coupons are archived, never deleted:
    // deleting would remove the coupons from customers' wallets.
    const archiveCampaign = async (id) => {
        if (!supabase) return;
        setCampaigns(prev => prev.map(c => c.id === id ? { ...c, status: 'archived' } : c));
        const { error } = await supabase.from('merchant_coupons').update({ status: 'archived' }).eq('id', id);
        if (error) {
            console.error("Failed to archive campaign:", error);
            showToast(error.message || "Failed to archive campaign", "error");
        } else {
            showToast("Campaign archived. Coupons already issued stay valid for customers.");
        }
        fetchCampaigns(currentPage);
    };

    const deleteCampaign = async (id) => {
        if (!supabase) return;

        // Optimistic UI update
        setCampaigns(prev => prev.filter(c => c.id !== id));

        const { error } = await supabase.from('merchant_coupons').delete().eq('id', id);
        if (error) {
            console.error("Failed to delete campaign:", error);
            showToast(error.message || "Failed to delete campaign", "error");
            fetchCampaigns(currentPage);
            return;
        }

        showToast("Campaign deleted");
        if (campaigns.length === 1 && currentPage > 1) {
            setCurrentPage(prev => prev - 1);
        } else {
            fetchCampaigns(currentPage);
        }
    };

    if ((isLoading && !hasLoadedOnce) || user === undefined) {
        return (
            <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 md:p-8">
                <div className="max-w-6xl mx-auto space-y-8">
                    <div><div className="h-8 w-56 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" /><div className="h-4 w-72 bg-slate-100 dark:bg-slate-800/50 rounded animate-pulse mt-2" /></div>
                    <SkeletonCardGrid count={6} variant="light" />
                </div>
            </div>
        );
    }

    if (!myBusiness && myBusinesses.length === 0) {
        return <div className="min-h-screen flex items-center justify-center text-slate-500">You must claim a business to create campaigns.</div>;
    }

    return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 md:p-8">
            <div className="max-w-6xl mx-auto space-y-8">

                {/* Header Setup */}
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4" dir={isRTL ? 'rtl' : 'ltr'}>
                    <div>
                        <h1 className="text-3xl font-bold bg-gradient-to-r from-emerald-600 to-teal-600 bg-clip-text text-transparent">
                            {isRTL ? 'حملات وكوبونات الولاء' : 'Loyalty Campaigns & Coupons'}
                        </h1>
                        <p className="text-slate-500 mt-1">
                            {isRTL
                                ? 'اجذب زواراً جدداً وارفع مبيعاتك عبر عروض ولاء يوزّعها تقدير بحيادية على الأعضاء الموثّقين.'
                                : 'Attract brand-new verified visitors, boost in-store sales, and reward community loyalty — with zero review bias.'}
                        </p>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto items-center">
                        {myBusinesses.length > 1 && (
                            <select
                                value={selectedBusinessId}
                                onChange={(e) => setSelectedBusinessId(e.target.value)}
                                className="h-10 px-3 py-2 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm"
                            >
                                {myBusinesses.map(b => (
                                    <option key={b.id} value={b.id}>{b.name || 'Unnamed Business'}</option>
                                ))}
                            </select>
                        )}

                        {/* Import Codes Modal */}
                        <Dialog open={isImportOpen} onOpenChange={(open) => { openForm(setIsImportOpen)(open); if (open) loadOdooLink(); else { setImportFrom('file'); setOdooLink(null); } }}>
                            <DialogTrigger asChild>
                                <Button className="w-full sm:w-auto bg-slate-800 hover:bg-slate-700 text-white shadow-sm border border-slate-700">
                                    <FileUp className="w-4 h-4 mr-2" />
                                    Import Codes
                                </Button>
                            </DialogTrigger>
                            <DialogContent className="sm:max-w-[700px] bg-white dark:bg-slate-950 max-h-[90vh] overflow-y-auto">
                                <DialogHeader>
                                    <DialogTitle>Import Pre-Generated Codes</DialogTitle>
                                    <DialogDescription>Upload a CSV or TXT file with one code per line. These will act as a new campaign.</DialogDescription>
                                </DialogHeader>

                                {isFreeTier ? (
                                    <p className="mt-4 rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 p-4 text-sm text-amber-800 dark:text-amber-300" data-testid="import-needs-pro">
                                        {isRTL ? 'استيراد الأكواد متاح في باقة Pro وما فوق.' : 'Importing your own codes needs the Pro plan or higher.'}
                                    </p>
                                ) : (
                                <form onSubmit={handleImportCoupon} className="space-y-6 mt-4">
                                    {odooLink && (
                                        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={isRTL ? 'مصدر الأكواد' : 'Where the codes come from'}>
                                            {[['file', isRTL ? 'من ملف' : 'From a file'], ['odoo', isRTL ? 'أكواد من Odoo' : 'Codes from Odoo']].map(([key, label]) => (
                                                <button key={key} type="button" role="radio" aria-checked={importFrom === key} onClick={() => chooseImportFrom(key)}
                                                    className={`p-3 text-center rounded-lg border-2 text-sm transition-all ${importFrom === key ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400' : 'border-slate-200 dark:border-slate-800'}`}>
                                                    {label}
                                                </button>
                                            ))}
                                        </div>
                                    )}

                                    {importFrom === 'odoo' && odooLink ? (
                                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 text-sm space-y-1" data-testid="odoo-import-source">
                                            <p className="font-medium">{isRTL ? `برنامج Odoo: ${odooLink.program_name || ''}` : `Odoo program: ${odooLink.program_name || ''}`}</p>
                                            <p className="text-slate-500">
                                                {odooLink.busyCampaign
                                                    ? (isRTL ? 'حملة أخرى تأخذ أكوادها من هذا البرنامج. أنهِها أو أرشفها أولاً.' : 'Another campaign already takes codes from this program. End or archive it first.')
                                                    : odooLink.available === null
                                                        ? (isRTL ? 'جارٍ عدّ الكوبونات…' : 'Counting coupons…')
                                                        : odooLink.previewError
                                                            ? odooLink.previewError
                                                            : (isRTL ? `${odooLink.available} كوبون غير مستخدم جاهز. تُضاف الكوبونات الجديدة تلقائياً كل 15 دقيقة.` : `${odooLink.available} unused coupons ready. New ones are added every 15 minutes.`)}
                                            </p>
                                        </div>
                                    ) : (
                                    <div className="border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-6 text-center bg-slate-50 dark:bg-slate-900/50 relative hover:bg-slate-100 dark:hover:bg-slate-800/50 transition-colors">
                                        <Input 
                                            type="file" 
                                            accept=".csv,.txt"
                                            onChange={handleFileUpload}
                                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                        />
                                        <Upload className="w-8 h-8 text-slate-400 mx-auto mb-3" />
                                        <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                                            {importFile ? importFile.name : 'Click or drag file to upload'}
                                        </p>
                                        <p className="text-xs text-slate-500 mt-1">
                                            {importCheck
                                                ? (isRTL ? `${importCheck.ok_count} كود جاهز` : `${importCheck.ok_count} codes ready`)
                                                : parsedCodes.length > 0 ? `Found ${parsedCodes.length} codes` : 'One code per line (TXT) or first column (CSV)'}
                                        </p>
                                    </div>

                                    )}

                                    {importFrom === 'file' && importCheck && (
                                        <RejectedCodesList rejected={importCheck.rejected} total={Number(importCheck.rejected_count) || 0} isRTL={isRTL} />
                                    )}

                                    {/* Reuse the Campaign form layout for offer details */}
                                    {(importFrom === 'odoo' ? Boolean(odooLink && !odooLink.busyCampaign && odooLink.available) : parsedCodes.length > 0) && (
                                        <div className="space-y-6 animate-in fade-in slide-in-from-top-4">
                                            <div className="space-y-3">
                                                <Label className="text-base font-semibold">1. Campaign Details</Label>
                                                <div className="grid grid-cols-2 gap-4">
                                                    <div className="space-y-2 col-span-2 sm:col-span-1">
                                                        <Label>Campaign Title</Label>
                                                        <Input placeholder="e.g. Influencer Codes" value={newCoupon.title} onChange={(e) => setNewCoupon({ ...newCoupon, title: e.target.value })} />
                                                    </div>
                                                    <div className="space-y-2 col-span-2 sm:col-span-1">
                                                        <Label>Target User Tier</Label>
                                                        <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={newCoupon.targetTier} onChange={(e) => setNewCoupon({ ...newCoupon, targetTier: e.target.value })}>
                                                            <option value="ALL">All Gader Tiers</option>
                                                            <option value="BRONZE_ONLY">Bronze Only</option>
                                                            <option value="SILVER_ONLY">Silver Only</option>
                                                            <option value="GOLD_ONLY">Gold Only</option>
                                                            <option value="VIP_ONLY">VIP Platinum Only</option>
                                                        </select>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="space-y-3">
                                                <Label className="text-base font-semibold">2. Offer Details</Label>
                                                <div className="grid grid-cols-3 gap-3">
                                                    <div onClick={() => setNewCoupon({ ...newCoupon, offerType: 'percentage' })} className={`p-3 text-center rounded-lg border-2 cursor-pointer transition-all ${newCoupon.offerType === 'percentage' ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400' : 'border-slate-200 dark:border-slate-800'}`}>% Discount</div>
                                                    <div onClick={() => setNewCoupon({ ...newCoupon, offerType: 'fixed' })} className={`p-3 text-center rounded-lg border-2 cursor-pointer transition-all ${newCoupon.offerType === 'fixed' ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400' : 'border-slate-200 dark:border-slate-800'}`}>Fixed Amount</div>
                                                    <div onClick={() => setNewCoupon({ ...newCoupon, offerType: 'free_item' })} className={`p-3 text-center rounded-lg border-2 cursor-pointer transition-all ${newCoupon.offerType === 'free_item' ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400' : 'border-slate-200 dark:border-slate-800'}`}>Free Item</div>
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-2 gap-4 bg-slate-50 dark:bg-slate-900/50 p-4 rounded-xl border border-slate-100 dark:border-slate-800">
                                                {newCoupon.offerType === 'percentage' && <div className="space-y-2 col-span-2"><Label>Discount Percentage (%)</Label><Input type="number" placeholder="20" value={newCoupon.value} onChange={(e) => setNewCoupon({ ...newCoupon, value: e.target.value })} /></div>}
                                                {newCoupon.offerType === 'fixed' && <div className="space-y-2 col-span-2"><Label>Discount Amount (LYD)</Label><Input type="number" placeholder="15" value={newCoupon.value} onChange={(e) => setNewCoupon({ ...newCoupon, value: e.target.value })} /></div>}
                                                {newCoupon.offerType === 'free_item' && <div className="space-y-2 col-span-2"><Label>Item Name</Label><Input placeholder="Free Coffee" value={newCoupon.itemName} onChange={(e) => setNewCoupon({ ...newCoupon, itemName: e.target.value })} /></div>}
                                            </div>

                                            <div className="grid grid-cols-2 gap-4">
                                                <div className="space-y-2">
                                                    <Label>Distribution Channel</Label>
                                                    <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={ruleWithinFamily(newCoupon.distributionRule, activeTab)} onChange={(e) => setNewCoupon({ ...newCoupon, distributionRule: e.target.value })}>
                                                        {allowedRules.map(rule => <option key={rule} value={rule}>{getRuleName(rule)}</option>)}
                                                    </select>
                                                </div>
                                                <div className="space-y-2">
                                                    <Label>Expiry Date</Label>
                                                    <Input type="date" value={newCoupon.expiryDate} onChange={(e) => setNewCoupon({ ...newCoupon, expiryDate: e.target.value })} />
                                                </div>
                                                <div className="space-y-2">
                                                    <Label>{isRTL ? 'صلاحية الكوبون بعد إصداره (أيام)' : 'Coupon validity after issue (days)'}</Label>
                                                    <Input type="number" min={3} max={90} value={newCoupon.validityDays} onChange={(e) => setNewCoupon({ ...newCoupon, validityDays: e.target.value })} />
                                                </div>
                                            </div>

                                            {importFrom === 'file' && (
                                            <label className="flex items-start gap-3 rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-sm cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    className="mt-1"
                                                    checked={returnExpiredCodes}
                                                    onChange={(e) => setReturnExpiredCodes(e.target.checked)}
                                                />
                                                <span>
                                                    <span className="font-medium">{isRTL ? 'أعد الكود إلى المخزون إذا انتهت صلاحية الكوبون دون استخدام' : 'Put a code back in stock when a coupon expires unused'}</span>
                                                    <span className="block text-xs text-slate-500 mt-0.5">
                                                        {isRTL
                                                            ? 'اختره فقط إذا كان نظام البيع لديك يرفض الكود بعد انتهاء صلاحيته في تقدير.'
                                                            : 'Only choose this if your till refuses a code once its Tagdeer coupon has expired.'}
                                                    </span>
                                                </span>
                                            </label>
                                            )}

                                            <Button type="submit" disabled={importFrom === 'file' && importCheck?.ok_count === 0} className="w-full bg-slate-800 hover:bg-slate-900 text-white dark:bg-slate-100 dark:hover:bg-white dark:text-slate-900">
                                                {importFrom === 'odoo'
                                                    ? (isRTL ? 'ابدأ الحملة من Odoo' : 'Start the campaign from Odoo')
                                                    : `Import ${importCheck ? importCheck.ok_count : parsedCodes.length} Codes`}
                                            </Button>
                                        </div>
                                    )}
                                </form>
                                )}
                            </DialogContent>
                        </Dialog>

                        {!isFreeTier && myBusiness && (
                            <TillCodesDialog
                                businessId={myBusiness.id}
                                supabase={supabase}
                                isRTL={isRTL}
                                showToast={showToast}
                                onChanged={() => fetchCampaigns(currentPage, activeTab)}
                            />
                        )}

                        {isEnterprise(merchantTier) && myBusiness && (
                            <OdooConnectionDialog
                                businessId={myBusiness.id}
                                supabase={supabase}
                                isRTL={isRTL}
                                showToast={showToast}
                                onChanged={() => fetchCampaigns(currentPage, activeTab)}
                            />
                        )}

                        {/* Create Coupon Modal */}
                        <Dialog open={isCreateOpen} onOpenChange={openForm(setIsCreateOpen)}>
                            <DialogTrigger asChild>
                                <Button className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 shadow-md">
                                    <Plus className="w-5 h-5 mr-2" />
                                    Create Campaign
                                </Button>
                            </DialogTrigger>
                            <DialogContent className="sm:max-w-[700px] bg-white dark:bg-slate-950 max-h-[90vh] overflow-y-auto">
                                <DialogHeader>
                                    <DialogTitle>Create New Coupon Campaign</DialogTitle>
                                    <DialogDescription>Define your offer, quantity, and how it gets distributed.</DialogDescription>
                                </DialogHeader>

                                <form onSubmit={handleCreateCoupon} className="space-y-6 mt-4">
                                    <ProgramTemplatePicker
                                        category={myBusiness?.category}
                                        family={activeTab}
                                        merchantTier={merchantTier}
                                        lang={lang || 'ar'}
                                        appliedId={appliedTemplateId}
                                        onApply={(template) => {
                                            setNewCoupon(prev => ({ ...prev, ...applyTemplate(template, prev.rules, { lang: lang || 'ar' }) }));
                                            setAppliedTemplateId(template.id);
                                        }}
                                    />

                                    {/* Basics */}
                                    <div className="space-y-3">
                                        <Label className="text-base font-semibold">1. Campaign Details</Label>
                                        <div className="grid grid-cols-2 gap-4">
                                            <div className="space-y-2 col-span-2 sm:col-span-1">
                                                <Label>Campaign Title (Internal)</Label>
                                                <Input placeholder="e.g. Summer VIP Promo" value={newCoupon.title} onChange={(e) => setNewCoupon({ ...newCoupon, title: e.target.value })} />
                                            </div>
                                            <div className="space-y-2 col-span-2 sm:col-span-1">
                                                <Label>{isRTL ? 'الفئة المستهدفة' : 'Target User Tier'}</Label>
                                                <select
                                                    disabled={isFreeTier}
                                                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background disabled:opacity-70"
                                                    value={isFreeTier ? 'ALL' : newCoupon.targetTier}
                                                    onChange={(e) => setNewCoupon({ ...newCoupon, targetTier: e.target.value })}
                                                >
                                                    <option value="ALL">{isRTL ? 'جميع الأعضاء الموثّقين (200+ قَدْر)' : 'All Unlocked Members (200+ Gader)'}</option>
                                                    <option value="BRONZE_ONLY">Bronze Only (200–999)</option>
                                                    <option value="SILVER_ONLY">Silver Only (1,000–4,999)</option>
                                                    <option value="GOLD_ONLY">Gold Only (5,000–19,999)</option>
                                                    <option value="VIP_ONLY">VIP Platinum Only (20,000+)</option>
                                                </select>
                                                {isFreeTier && (
                                                    <p className="text-[11px] text-emerald-700 font-medium">
                                                        {isRTL
                                                            ? 'حملات البداية المجانية تصل لجميع الأعضاء الموثّقين لتعظيم الزيارات. الترقية لـ Pro تفتح استهداف VIP.'
                                                            : 'Free Starter reaches all unlocked community members to maximize foot traffic. Upgrade to Pro for VIP-only targeting.'}
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Offer Type */}
                                    <div className="space-y-3">
                                        <Label className="text-base font-semibold">2. Offer Details</Label>
                                        <div className="grid grid-cols-3 gap-3">
                                            <div
                                                onClick={() => setNewCoupon({ ...newCoupon, offerType: 'percentage' })}
                                                className={`p-3 text-center rounded-lg border-2 cursor-pointer transition-all ${newCoupon.offerType === 'percentage' ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400' : 'border-slate-200 dark:border-slate-800'}`}
                                            >
                                                % Discount
                                            </div>
                                            <div
                                                onClick={() => setNewCoupon({ ...newCoupon, offerType: 'fixed' })}
                                                className={`p-3 text-center rounded-lg border-2 cursor-pointer transition-all ${newCoupon.offerType === 'fixed' ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400' : 'border-slate-200 dark:border-slate-800'}`}
                                            >
                                                Fixed Amount
                                            </div>
                                            <div
                                                onClick={() => setNewCoupon({ ...newCoupon, offerType: 'free_item' })}
                                                className={`p-3 text-center rounded-lg border-2 cursor-pointer transition-all ${newCoupon.offerType === 'free_item' ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400' : 'border-slate-200 dark:border-slate-800'}`}
                                            >
                                                Free Item
                                            </div>
                                        </div>
                                    </div>

                                    {/* Dynamic Fields based on Offer Type */}
                                    <div className="grid grid-cols-2 gap-4 bg-slate-50 dark:bg-slate-900/50 p-4 rounded-xl border border-slate-100 dark:border-slate-800">
                                        {newCoupon.offerType === 'percentage' && (
                                            <div className="space-y-2 col-span-2">
                                                <Label>Discount Percentage (%)</Label>
                                                <Input type="number" placeholder="e.g. 20" value={newCoupon.value} onChange={(e) => setNewCoupon({ ...newCoupon, value: e.target.value })} />
                                            </div>
                                        )}
                                        {newCoupon.offerType === 'fixed' && (
                                            <div className="space-y-2 col-span-2">
                                                <Label>{newCoupon.giftVoucher && newCoupon.mechanic === 'coupon' ? 'Gift voucher value (LYD)' : 'Discount Amount (LYD)'}</Label>
                                                <Input type="number" placeholder="e.g. 15" value={newCoupon.value} onChange={(e) => setNewCoupon({ ...newCoupon, value: e.target.value })} />
                                                {newCoupon.mechanic === 'coupon' && (
                                                    <label className="flex items-start gap-2 pt-2 text-sm cursor-pointer">
                                                        <input
                                                            type="checkbox"
                                                            className="mt-1"
                                                            data-testid="gift-voucher-toggle"
                                                            checked={newCoupon.giftVoucher}
                                                            onChange={(e) => setNewCoupon({
                                                                ...newCoupon,
                                                                giftVoucher: e.target.checked,
                                                                validityDays: e.target.checked ? String(GIFT_VOUCHER_VALIDITY_DAYS) : initialCouponState.validityDays,
                                                            })}
                                                        />
                                                        <span>
                                                            <span className="block font-medium">{isRTL ? 'قسيمة هدية' : 'Gift voucher'}</span>
                                                            <span className="block text-xs text-slate-500">
                                                                {isRTL
                                                                    ? `مجانية للعميل، بقيمة ثابتة. ${giftVoucherTerms('ar')} لا تُباع.`
                                                                    : `Free to the customer, worth a fixed amount off their bill. ${giftVoucherTerms('en')} Never sold.`}
                                                            </span>
                                                        </span>
                                                    </label>
                                                )}
                                            </div>
                                        )}
                                        {newCoupon.offerType === 'free_item' && (
                                            <div className="space-y-2 col-span-2">
                                                <Label>Item Name</Label>
                                                <Input placeholder="e.g. Free Dessert" value={newCoupon.itemName} onChange={(e) => setNewCoupon({ ...newCoupon, itemName: e.target.value })} />
                                            </div>
                                        )}
                                    </div>

                                    {/* Step 3: Quantity & Expiry */}
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label>{isRTL ? 'عدد الكوبونات' : 'Initial Quantity'}</Label>
                                            <Input
                                                type="number"
                                                min={1}
                                                max={isFreeTier ? 25 : undefined}
                                                placeholder={isFreeTier ? '25' : '50'}
                                                value={newCoupon.quantity}
                                                onChange={(e) => setNewCoupon({ ...newCoupon, quantity: e.target.value })}
                                            />
                                            <p className="text-xs text-slate-500">
                                                {isFreeTier
                                                    ? (isRTL ? 'الحد الأقصى لحملة البداية المجانية: 25 كوبوناً.' : 'Free Starter limit: up to 25 coupons.')
                                                    : (isRTL ? 'كم عدد الكوبونات المتاحة في هذه الحملة؟' : 'How many coupons to offer in this campaign?')}
                                            </p>
                                            {campaignCostLine(newCoupon, lang || 'ar') && (
                                                <p className="text-xs font-medium text-slate-700 dark:text-slate-300" data-testid="campaign-cost-line">
                                                    {campaignCostLine(newCoupon, lang || 'ar')}
                                                </p>
                                            )}
                                        </div>
                                        <div className="space-y-2">
                                            <Label>Expiry Date</Label>
                                            <Input type="date" value={newCoupon.expiryDate} onChange={(e) => setNewCoupon({ ...newCoupon, expiryDate: e.target.value })} />
                                            <p className="text-xs text-slate-500">When does this campaign end?</p>
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="validity-days">{isRTL ? 'صلاحية الكوبون بعد إصداره (أيام)' : 'Coupon validity after issue (days)'}</Label>
                                            <Input id="validity-days" type="number" min={3} max={90} value={newCoupon.validityDays} onChange={(e) => setNewCoupon({ ...newCoupon, validityDays: e.target.value })} />
                                            <p className="text-xs text-slate-500">{isRTL ? 'من 3 إلى 90 يوماً من تاريخ استلام الزبون للكوبون. ينتهي الكوبون أبكر إذا انتهت الحملة.' : '3 to 90 days from when the customer receives it. Ends earlier if the campaign ends first.'}</p>
                                        </div>
                                    </div>

                                    {/* Step 4: Distribution Rule */}
                                    <div className="space-y-3">
                                        <Label className="text-base font-semibold">3. Distribution Channel</Label>
                                        <div className="space-y-3">

                                            {allowedRules.includes('PUBLIC_POOL') && <div
                                                data-testid="channel-option-PUBLIC_POOL"
                                                onClick={() => setNewCoupon({ ...newCoupon, distributionRule: 'PUBLIC_POOL' })}
                                                className={`flex gap-4 p-4 rounded-xl border-2 cursor-pointer transition-all ${ruleWithinFamily(newCoupon.distributionRule, activeTab) === 'PUBLIC_POOL' ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-900/20' : 'border-slate-200 dark:border-slate-800 hover:border-indigo-300'}`}
                                            >
                                                <div className={`p-2 rounded-full shrink-0 ${ruleWithinFamily(newCoupon.distributionRule, activeTab) === 'PUBLIC_POOL' ? 'bg-indigo-500 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>
                                                    <Sparkles className="w-6 h-6" />
                                                </div>
                                                <div>
                                                    <h4 className="font-semibold text-slate-900 dark:text-slate-100">
                                                        {isRTL ? 'صندوق اكتشاف المجتمع (جذب زوار جدد)' : 'Community Discovery Pool (Attract New Visitors)'}
                                                    </h4>
                                                    <p className="text-sm text-slate-500 mt-1">
                                                        {isRTL
                                                            ? 'يوزّعه تقدير تلقائياً وبحيادية على الأعضاء الموثّقين (200+ قَدْر) مع أولوية لمن لم يزوروا نشاطك بعد — لجلب زوار جدد ومبيعات حقيقية دون أي تحيّز في مؤشر القَدْر.'
                                                            : 'Distributed neutrally by Tagdeer to verified members (200+ Gader), prioritizing people who have never visited your business — drives fresh foot traffic with zero Gader Index bias.'}
                                                    </p>
                                                </div>
                                            </div>}

                                            {allowedRules.includes('VIP_SCAN') && <div
                                                data-testid="channel-option-VIP_SCAN"
                                                onClick={() => setNewCoupon({ ...newCoupon, distributionRule: 'VIP_SCAN' })}
                                                className={`flex gap-4 p-4 rounded-xl border-2 cursor-pointer transition-all ${ruleWithinFamily(newCoupon.distributionRule, activeTab) === 'VIP_SCAN' ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20' : 'border-slate-200 dark:border-slate-800 hover:border-emerald-300'}`}
                                            >
                                                <div className={`p-2 rounded-full shrink-0 ${ruleWithinFamily(newCoupon.distributionRule, activeTab) === 'VIP_SCAN' ? 'bg-emerald-500 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>
                                                    <QrCode className="w-6 h-6" />
                                                </div>
                                                <div>
                                                    <h4 className="font-semibold text-slate-900 dark:text-slate-100">
                                                        {isRTL ? 'منح مباشر بمسح بطاقة القَدْر' : 'In-Store Digital Gader Card Grant'}
                                                    </h4>
                                                    <p className="text-sm text-slate-500 mt-1">
                                                        {isRTL
                                                            ? 'احتفظ بها لمنحها مباشرة لعملائك داخل الفرع عند مسح بطاقة القَدْر الرقمية الخاصة بهم كمكافأة ولاء.'
                                                            : 'Manually award a coupon directly to a customer when you scan their Digital Gader Card in-store to reward loyal repeat visits.'}
                                                    </p>
                                                </div>
                                            </div>}

                                            {allowedRules.includes('RESOLUTION_ONLY') && <div
                                                data-testid="channel-option-RESOLUTION_ONLY"
                                                onClick={() => setNewCoupon({ ...newCoupon, distributionRule: 'RESOLUTION_ONLY' })}
                                                className={`flex gap-4 p-4 rounded-xl border-2 cursor-pointer transition-all ${ruleWithinFamily(newCoupon.distributionRule, activeTab) === 'RESOLUTION_ONLY' ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20' : 'border-slate-200 dark:border-slate-800 hover:border-emerald-300'}`}
                                            >
                                                <div className={`p-2 rounded-full shrink-0 ${ruleWithinFamily(newCoupon.distributionRule, activeTab) === 'RESOLUTION_ONLY' ? 'bg-emerald-500 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>
                                                    <MessageCircle className="w-6 h-6" />
                                                </div>
                                                <div>
                                                    <h4 className="font-semibold text-slate-900 dark:text-slate-100">
                                                        {isRTL ? 'كوبون اعتذار خاص (صندوق الحلول)' : 'Private Service Recovery (Inbox Only)'}
                                                    </h4>
                                                    <p className="text-sm text-slate-500 mt-1">
                                                        {isRTL
                                                            ? 'مخفي عن الصندوق العام؛ يُستخدم فقط كهدية اعتذار عند التواصل الخاص لحل مشكلة عميل عبر صندوق الحلول.'
                                                            : 'Hidden from public pools; attach privately as a goodwill gift when resolving a customer issue in your Resolution Inbox.'}
                                                    </p>
                                                </div>
                                            </div>}

                                        </div>
                                    </div>

                                    <ProgramMechanicPicker
                                        mechanic={mechanicsForRule(ruleWithinFamily(newCoupon.distributionRule, activeTab)).includes(newCoupon.mechanic) ? newCoupon.mechanic : 'coupon'}
                                        rules={newCoupon.rules}
                                        distributionRule={ruleWithinFamily(newCoupon.distributionRule, activeTab)}
                                        targetTier={newCoupon.targetTier}
                                        merchantTier={merchantTier}
                                        lang={lang || 'ar'}
                                        publicCode={newCoupon.publicCode || ''}
                                        businessName={myBusiness?.name || ''}
                                        onChange={(patch) => setNewCoupon(prev => ({ ...prev, ...patch }))}
                                    />

                                    <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                                        <Button type="submit" className="w-full h-12 text-lg">
                                            Launch Campaign
                                        </Button>
                                    </div>
                                </form>

                            </DialogContent>
                        </Dialog>

                    </div>
                </div>

                {/* Bilingual Merchant Loyalty Coupons Playbook & Anti-Bias Explainer */}
                <LoyaltyCouponsPlaybook
                    lang={lang || 'ar'}
                    minGader={minGaderForRewards}
                    tier={merchantTier}
                    activeCampaignCount={activeCampaignCount}
                    poolCount={channelCounts.pool}
                    walkInCount={channelCounts.walkIn}
                    onCreateClick={() => openForm(setIsCreateOpen)(true)}
                    defaultExpanded={campaigns.length === 0}
                />

                <CampaignChannelTabs
                    activeTab={activeTab}
                    onChange={changeTab}
                    counts={{ grow: channelCounts.pool, counter: channelCounts.walkIn + channelCounts.apology }}
                    redemptions={totalRedemptions(redemptionSummary)}
                    lang={lang || 'ar'}
                    inboxHref={`${portalBase}/inbox`}
                    dashboardHref={`${portalBase}/dashboard`}
                />

                {/* Campaign List */}
                <div id="campaign-tabpanel" role="tabpanel" aria-labelledby={`campaign-tab-${activeTab}`} aria-busy={isLoading} className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 transition-opacity ${isLoading ? 'opacity-60' : ''}`}>
                    {campaigns.map((campaign) => (
                        <Card key={campaign.id} className="border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col group relative">

                            <div className="absolute top-4 right-4 z-10">
                                {getStatusBadge(campaign.status)}
                            </div>

                            <div className="p-6 pb-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30">
                                <div className="w-12 h-12 bg-white dark:bg-slate-950 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 flex items-center justify-center mb-4">
                                    <Gift className="w-6 h-6 text-emerald-700" />
                                </div>
                                <h3 className="text-xl font-bold text-slate-800 dark:text-white mb-1">
                                    {formatOfferTitle(campaign)}
                                </h3>
                                <div className="flex items-center text-sm text-slate-500 gap-1.5">
                                    {getRuleIcon(campaign.rule)} {getRuleName(campaign.rule)}
                                </div>
                                {campaign.mechanic && campaign.mechanic !== 'coupon' && (
                                    <div className="mt-2 flex flex-wrap items-center gap-2" data-testid={`mechanic-${campaign.id}`}>
                                        <Badge variant="secondary" className="text-[10px]">{mechanicLabel(campaign.mechanic, lang || 'ar')}</Badge>
                                        <span className="text-xs text-slate-500">{describeRules(campaign.mechanic, campaign.rules, campaign.targetTier)}</span>
                                    </div>
                                )}
                                {campaign.rules?.gift_voucher === true && (
                                    <div className="mt-2 flex flex-wrap items-center gap-2" data-testid={`gift-voucher-${campaign.id}`}>
                                        <Badge variant="secondary" className="text-[10px]">{giftVoucherLabel(campaign.value, isRTL ? 'ar' : 'en')}</Badge>
                                        <span className="text-xs text-slate-500">{giftVoucherTerms(isRTL ? 'ar' : 'en')}</span>
                                    </div>
                                )}
                                {campaign.mechanic === 'promotion' && campaign.rule === 'VIP_SCAN' && !['archived', 'expired', 'exhausted'].includes(campaign.status) && (
                                    <PromotionCodeEditor
                                        programId={campaign.id}
                                        code={promotionCodes[campaign.id]?.code || null}
                                        codeUses={promotionCodes[campaign.id]?.code_uses || 0}
                                        firstVisitOnly={campaign.rules?.first_visit_only === true}
                                        targetTier={campaign.targetTier || 'ALL'}
                                        businessName={myBusiness?.name || ''}
                                        lang={lang || 'ar'}
                                        onChanged={() => fetchCampaigns(currentPage, activeTab)}
                                    />
                                )}
                            </div>

                            <CardContent className="p-0 flex-1 flex flex-col justify-between">
                                <div className="p-6 py-5">
                                    <div className="flex justify-between text-sm mb-2">
                                        <span className="text-slate-500">Claimed</span>
                                        <span className="font-bold">{campaign.claimed} / {campaign.total}</span>
                                    </div>

                                    <div className="w-full bg-slate-200 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
                                        <div
                                            className={`h-full rounded-full transition-all ${campaign.status === 'exhausted' ? 'bg-red-500' :
                                                campaign.rule === 'PUBLIC_POOL' ? 'bg-indigo-500' :
                                                    campaign.rule === 'VIP_SCAN' ? 'bg-emerald-500' : 'bg-emerald-500'
                                                }`}
                                            style={{ width: `${(campaign.claimed / campaign.total) * 100}%` }}
                                        />
                                    </div>

                                    {campaign.source === 'merchant_import' && (
                                        <ImportedCodesStock
                                            campaign={campaign}
                                            stock={codeStock[campaign.id]}
                                            supabase={supabase}
                                            isRTL={isRTL}
                                            showToast={showToast}
                                            onChanged={() => fetchCampaigns(currentPage, activeTab)}
                                        />
                                    )}

                                    <p className="text-sm text-slate-500 mt-3" data-testid={`redeemed-${campaign.id}`}>
                                        {isRTL ? 'استُخدم: ' : 'Used in store: '}
                                        <span className="font-semibold text-slate-700 dark:text-slate-300">{redemptionSummary[campaign.id]?.redeemed || 0}</span>
                                    </p>

                                    <p className="text-xs text-slate-400 mt-4 flex items-center justify-between">
                                        <span>Expires: {campaign.expiry}{campaign.validityDays ? ` • Coupons valid ${campaign.validityDays} days` : ''}</span>
                                        <Badge variant="outline" className="text-[10px] uppercase">{campaign.targetTier}</Badge>
                                    </p>
                                </div>

                                <div className="grid grid-cols-3 border-t border-slate-100 dark:border-slate-800">
                                    <button onClick={() => { setEditingCampaign({ ...campaign, originalRule: campaign.rule }); setIsEditOpen(true); }} className="flex items-center justify-center py-3 text-sm font-medium text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 transition-colors border-r border-slate-100 dark:border-slate-800">
                                        <Edit className="w-4 h-4 mr-2" /> Edit
                                    </button>
                                    <button onClick={() => toggleStatus(campaign.id, campaign.status)} disabled={campaign.status === 'exhausted' || campaign.status === 'expired' || campaign.status === 'archived'} className="flex items-center justify-center py-3 text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors border-r border-slate-100 dark:border-slate-800 disabled:opacity-50">
                                        {campaign.status === 'paused' || campaign.status === 'exhausted' ? (
                                            <><Play className="w-4 h-4 mr-1" /> Resume</>
                                        ) : (
                                            <><Pause className="w-4 h-4 mr-1" /> Pause</>
                                        )}
                                    </button>
                                    {campaign.claimed > 0 ? (
                                        <button onClick={() => archiveCampaign(campaign.id)} disabled={campaign.status === 'archived'} title="Customers hold coupons from this campaign, so it is archived instead of deleted" className="flex items-center justify-center py-3 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors disabled:opacity-50">
                                            <Archive className="w-4 h-4 mr-1" /> Archive
                                        </button>
                                    ) : (
                                        <button onClick={() => deleteCampaign(campaign.id)} className="flex items-center justify-center py-3 text-sm font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors">
                                            <Trash2 className="w-4 h-4 mr-1" /> Del
                                        </button>
                                    )}
                                </div>
                            </CardContent>
                        </Card>
                    ))}

                    {/* Empty State Card */}
                    <button
                        onClick={() => openForm(setIsCreateOpen)(true)}
                        className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl flex flex-col items-center justify-center text-slate-500 hover:text-emerald-700 hover:border-emerald-400 hover:bg-emerald-50/50 dark:hover:bg-emerald-900/20 transition-all min-h-[300px]"
                    >
                        <div className="w-14 h-14 bg-slate-100 dark:bg-slate-800 rounded-full flex items-center justify-center mb-4 text-inherit">
                            <Plus className="w-6 h-6" />
                        </div>
                        <h3 className="font-semibold text-lg text-slate-700 dark:text-slate-300">
                            {activeTab === 'grow'
                                ? (isRTL ? 'حملة جديدة لصندوق المجتمع' : 'New community pool campaign')
                                : (isRTL ? 'عرض جديد للكاونتر أو للاعتذار' : 'New walk-in or apology offer')}
                        </h3>
                        <p className="text-sm mt-2">
                            {activeTab === 'grow'
                                ? (isRTL ? 'يوزّعه تقدير على أعضاء لم يزوروك بعد' : 'Tagdeer gives it to members who have not visited you yet')
                                : (isRTL ? 'تمنحه أنت عند مسح البطاقة أو عند حل شكوى' : 'You grant it at the counter or when resolving a complaint')}
                        </p>
                    </button>

                </div>
                {totalCount > PAGE_SIZE && (
                    <Pagination
                        currentPage={currentPage}
                        totalItems={totalCount}
                        pageSize={PAGE_SIZE}
                        onPageChange={setCurrentPage}
                        variant="light"
                    />
                )}
            </div>

            {/* Edit Modal (Immutability UX handled by disabling fields when active) */}
            <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
                <DialogContent className="sm:max-w-[700px] bg-white dark:bg-slate-950 max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>Edit Campaign</DialogTitle>
                        <DialogDescription>
                            {editingCampaign?.status === 'active'
                                ? "Active campaigns are locked. Pause the campaign to edit Offer Type and Value."
                                : "Modify your campaign details."}
                        </DialogDescription>
                    </DialogHeader>

                    {editingCampaign && (
                        <form onSubmit={handleEditCampaignSubmit} className="space-y-6 mt-4">
                            <div className="space-y-3">
                                <Label className="text-base font-semibold">1. Campaign Details</Label>
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2 col-span-2 sm:col-span-1">
                                        <Label>Campaign Title (Internal)</Label>
                                        <Input value={editingCampaign.title || ''} onChange={(e) => setEditingCampaign({ ...editingCampaign, title: e.target.value })} />
                                    </div>
                                    <div className="space-y-2 col-span-2 sm:col-span-1">
                                        <Label>Target User Tier</Label>
                                        <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background" value={editingCampaign.targetTier} onChange={(e) => setEditingCampaign({ ...editingCampaign, targetTier: e.target.value })}>
                                            <option value="ALL">All Gader Tiers</option>
                                            <option value="BRONZE_ONLY">Bronze Only</option>
                                            <option value="SILVER_ONLY">Silver Only</option>
                                            <option value="GOLD_ONLY">Gold Only</option>
                                            <option value="VIP_ONLY">VIP Platinum Only</option>
                                        </select>
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-3 opacity-80 bg-slate-50 dark:bg-slate-900/50 p-4 rounded-xl border border-slate-100 dark:border-slate-800">
                                <div className="flex justify-between items-center">
                                    <Label className="text-base font-semibold">2. Offer Details</Label>
                                    {editingCampaign.status === 'active' && <Badge variant="secondary">Locked due to Active Status</Badge>}
                                </div>

                                <div className="grid grid-cols-2 gap-4 mt-2">
                                    <div className="space-y-2 col-span-2 sm:col-span-1">
                                        <Label>Offer Type</Label>
                                        <select
                                            disabled={editingCampaign.status === 'active'}
                                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50"
                                            value={editingCampaign.type}
                                            onChange={(e) => setEditingCampaign({ ...editingCampaign, type: e.target.value })}
                                        >
                                            <option value="percentage">% Discount</option>
                                            <option value="fixed">Fixed Amount</option>
                                            <option value="free_item">Free Item</option>
                                        </select>
                                    </div>
                                    <div className="space-y-2 col-span-2 sm:col-span-1">
                                        <Label>{editingCampaign.type === 'free_item' ? 'Item Name' : 'Value'}</Label>
                                        <Input
                                            disabled={editingCampaign.status === 'active'}
                                            value={editingCampaign.type === 'free_item' ? (editingCampaign.itemName || '') : (editingCampaign.value || '')}
                                            onChange={(e) => {
                                                if (editingCampaign.type === 'free_item') setEditingCampaign({ ...editingCampaign, itemName: e.target.value });
                                                else setEditingCampaign({ ...editingCampaign, value: e.target.value });
                                            }}
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                {editingCampaign.source === 'merchant_import' ? (
                                    <div className="space-y-2">
                                        <Label>{isRTL ? 'الكمية' : 'Quantity'}</Label>
                                        <p className="text-sm text-slate-600 dark:text-slate-400">
                                            {isRTL
                                                ? 'تتبع الكمية أكوادك المستوردة. أضف أكوادًا من بطاقة الحملة.'
                                                : 'The quantity follows your imported codes. Add codes from the campaign card.'}
                                        </p>
                                    </div>
                                ) : (
                                <div className="space-y-2">
                                    <Label>Initial Quantity (Current: {editingCampaign.total})</Label>
                                    <Input type="number" min={editingCampaign.claimed} value={editingCampaign.total} onChange={(e) => setEditingCampaign({ ...editingCampaign, total: e.target.value })} />
                                    <p className="text-xs text-slate-500">Cannot be lower than claimed ({editingCampaign.claimed})</p>
                                </div>
                                )}
                                <div className="space-y-2">
                                    <Label>Expiry Date</Label>
                                    <Input type="date" value={editingCampaign.expiry} onChange={(e) => setEditingCampaign({ ...editingCampaign, expiry: e.target.value })} />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <Label>{isRTL ? 'قناة التوزيع' : 'Distribution Channel'}</Label>
                                <select data-testid="edit-channel" className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={editingCampaign.rule} onChange={(e) => setEditingCampaign({ ...editingCampaign, rule: e.target.value })}>
                                    {rulesForFamily(familyOfRule(editingCampaign.originalRule || editingCampaign.rule)).map(rule => (
                                        <option key={rule} value={rule}>{getRuleName(rule)}</option>
                                    ))}
                                </select>
                            </div>

                            <Button type="submit" className="w-full">Save Changes</Button>
                        </form>
                    )}
                </DialogContent>
            </Dialog>

        </div>
    );
}
