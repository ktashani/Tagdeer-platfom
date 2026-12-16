"use client";

import { Lock } from 'lucide-react';
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    MECHANIC_HINTS,
    PERK_TIERS,
    mechanicLabel,
    mechanicsForRule,
    isMechanicAllowedOnPlan,
    tierName,
    supportsTimingRules,
} from '@/lib/loyaltyMechanics';
import {
    canHavePublicCode,
    generatePromotionCode,
    normalizePromotionCode,
    promotionCodeProblem,
} from '@/lib/promotionCodes';

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const hourText = (h) => `${String(h).padStart(2, '0')}:00`;

/**
 * P4: picks how a loyalty program works (coupon, promotion, Buy X get Y,
 * stamp card, tier perk) and edits that mechanic's rules.
 *
 * Only the mechanics that fit the chosen channel are offered. Mechanics the
 * merchant's plan doesn't include are shown locked, so the merchant can see
 * what Pro adds. The database enforces the same matrix.
 */
export default function ProgramMechanicPicker({
    mechanic = 'coupon',
    rules = {},
    distributionRule,
    targetTier = 'ALL',
    merchantTier = 'Free',
    lang = 'en',
    publicCode = '',
    businessName = '',
    onChange,
}) {
    const isRTL = lang === 'ar';
    const options = mechanicsForRule(distributionRule);
    const setRule = (key, value) => onChange({ rules: { ...rules, [key]: value } });

    return (
        <div className="space-y-3" data-testid="program-mechanic-picker">
            <Label className="text-base font-semibold">{isRTL ? '4. نوع البرنامج' : '4. Program type'}</Label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2" role="radiogroup" aria-label={isRTL ? 'نوع البرنامج' : 'Program type'}>
                {options.map((m) => {
                    const locked = !isMechanicAllowedOnPlan(m, merchantTier);
                    const selected = mechanic === m;
                    return (
                        <button
                            type="button"
                            key={m}
                            role="radio"
                            aria-checked={selected}
                            disabled={locked}
                            data-testid={`mechanic-option-${m}`}
                            onClick={() => onChange({
                                mechanic: m,
                                ...(m === 'tier_perk' && !PERK_TIERS.includes(targetTier) ? { targetTier: 'GOLD_ONLY' } : {}),
                            })}
                            className={`p-3 text-sm rounded-lg border-2 text-start transition-all disabled:opacity-60 disabled:cursor-not-allowed ${selected ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-800 dark:text-emerald-300' : 'border-slate-200 dark:border-slate-800 hover:border-emerald-300'}`}
                        >
                            <span className="font-semibold flex items-center gap-1">
                                {mechanicLabel(m, lang)}
                                {locked && <Lock className="w-3 h-3" aria-label={isRTL ? 'يتطلب باقة Pro' : 'Needs the Pro plan'} />}
                            </span>
                        </button>
                    );
                })}
            </div>
            <p className="text-xs text-slate-500">{MECHANIC_HINTS[mechanic] || MECHANIC_HINTS.coupon}</p>
            {options.some((m) => !isMechanicAllowedOnPlan(m, merchantTier)) && (
                <p className="text-[11px] text-amber-700">
                    {isRTL ? 'العروض وبطاقات الأختام وميزات المستوى متاحة في باقة Pro.' : 'Promotions, Buy X get Y, stamp cards and tier perks come with the Pro plan.'}
                </p>
            )}

            {mechanic === 'promotion' && (
                <div className="space-y-2">
                    <Label htmlFor="per-person-limit">{isRTL ? 'عدد مرات الاستخدام لكل شخص' : 'Uses per person'}</Label>
                    <Input id="per-person-limit" type="number" min={1} max={10}
                        value={rules.per_person_limit ?? 1}
                        onChange={(e) => setRule('per_person_limit', e.target.value)} />
                    <p className="text-xs text-slate-500">{isRTL ? 'ينتهي العرض في تاريخ الانتهاء أعلاه.' : 'The promotion ends on the expiry date above.'}</p>

                    {canHavePublicCode(mechanic, distributionRule) && (
                        <div className="mt-3 p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2" data-testid="public-code-section">
                            <label className="flex items-center gap-2 text-sm font-medium">
                                <input
                                    type="checkbox"
                                    data-testid="public-code-toggle"
                                    checked={publicCode !== ''}
                                    disabled={!!rules.first_visit_only || targetTier !== 'ALL'}
                                    onChange={(e) => onChange({ publicCode: e.target.checked ? generatePromotionCode(businessName) : '' })}
                                />
                                {isRTL ? 'رمز يمكن لأي شخص رؤيته' : 'A code anyone can see'}
                            </label>
                            <p className="text-xs text-slate-500">
                                {isRTL
                                    ? 'شارك الرمز على صفحتك أو في منشوراتك. يظهر لأعضاء تقدير المسجلين، ويكتبه الكاشير في الماسح. كل استخدام يُحسب من العدد الكلي.'
                                    : 'Share it on your page or in your posts. Signed-in Tagdeer members see it, and the cashier types it into the scanner. Every use counts toward the total.'}
                            </p>
                            {(rules.first_visit_only || targetTier !== 'ALL') && (
                                <p className="text-[11px] text-amber-700">
                                    {isRTL
                                        ? 'عروض الترحيب والعروض المخصصة لمستوى واحد تعمل ببطاقة القَدْر فقط.'
                                        : 'Welcome offers and offers for one member level work with the Gader Pass only.'}
                                </p>
                            )}
                            {publicCode !== '' && (
                                <div className="flex gap-2">
                                    <Input
                                        aria-label={isRTL ? 'الرمز' : 'Code'}
                                        data-testid="public-code-input"
                                        maxLength={20}
                                        dir="ltr"
                                        value={publicCode}
                                        onChange={(e) => onChange({ publicCode: normalizePromotionCode(e.target.value) })}
                                    />
                                    <button
                                        type="button"
                                        className="px-3 text-xs rounded-md border border-slate-200 dark:border-slate-700 whitespace-nowrap"
                                        onClick={() => onChange({ publicCode: generatePromotionCode(businessName) })}
                                    >
                                        {isRTL ? 'رمز جديد' : 'New code'}
                                    </button>
                                </div>
                            )}
                            {publicCode !== '' && promotionCodeProblem(publicCode, { firstVisitOnly: !!rules.first_visit_only, targetTier, lang }) && (
                                <p className="text-xs text-red-600" role="alert">
                                    {promotionCodeProblem(publicCode, { firstVisitOnly: !!rules.first_visit_only, targetTier, lang })}
                                </p>
                            )}
                        </div>
                    )}
                </div>
            )}

            {mechanic === 'buy_x_get_y' && (
                <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                        <Label htmlFor="buy-quantity">{isRTL ? 'يشتري (العدد)' : 'Buy (how many)'}</Label>
                        <Input id="buy-quantity" type="number" min={1} max={20} value={rules.buy_quantity ?? ''} onChange={(e) => setRule('buy_quantity', e.target.value)} />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="buy-item">{isRTL ? 'ماذا يشتري' : 'What they buy'}</Label>
                        <Input id="buy-item" maxLength={80} placeholder={isRTL ? 'مثلاً قهوة' : 'e.g. coffee'} value={rules.buy_item ?? ''} onChange={(e) => setRule('buy_item', e.target.value)} />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="get-quantity">{isRTL ? 'يحصل على (العدد)' : 'Get (how many)'}</Label>
                        <Input id="get-quantity" type="number" min={1} max={10} value={rules.get_quantity ?? ''} onChange={(e) => setRule('get_quantity', e.target.value)} />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="get-item">{isRTL ? 'ماذا يحصل (اختياري)' : 'What they get (optional)'}</Label>
                        <Input id="get-item" maxLength={80} placeholder={isRTL ? 'نفس المنتج' : 'Same item'} value={rules.get_item ?? ''} onChange={(e) => setRule('get_item', e.target.value)} />
                    </div>
                    <p className="text-xs text-slate-500 col-span-2">{isRTL ? 'يؤكد الكاشير السلة قبل تطبيق العرض.' : 'The cashier confirms the basket before the offer is applied.'}</p>
                </div>
            )}

            {mechanic === 'stamp_card' && (
                <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                        <Label htmlFor="stamps-required">{isRTL ? 'عدد الأختام' : 'Stamps to fill the card'}</Label>
                        <Input id="stamps-required" type="number" min={3} max={20} value={rules.stamps_required ?? ''} onChange={(e) => setRule('stamps_required', e.target.value)} />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="card-validity">{isRTL ? 'مدة البطاقة (أيام)' : 'Card lasts (days)'}</Label>
                        <Input id="card-validity" type="number" min={14} max={365} value={rules.card_validity_days ?? ''} onChange={(e) => setRule('card_validity_days', e.target.value)} />
                    </div>
                    <div className="space-y-2 col-span-2">
                        <Label htmlFor="starter-stamps">{isRTL ? 'أختام هدية عند البدء' : 'Free starter stamps'}</Label>
                        <select id="starter-stamps" data-testid="starter-stamps"
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                            value={rules.starter_stamps ?? 0}
                            onChange={(e) => setRule('starter_stamps', Number(e.target.value))}>
                            {[0, 1, 2].map((n) => (
                                <option key={n} value={n}>
                                    {isRTL ? (n === 0 ? 'بدون' : n === 1 ? 'ختم واحد' : 'ختمان') : (n === 0 ? 'None' : n === 1 ? '1 stamp' : '2 stamps')}
                                </option>
                            ))}
                        </select>
                        <p className="text-xs text-slate-500">{isRTL ? 'بطاقة تبدأ بختم مجاني تُكمَل أكثر من بطاقة فارغة. يُحتسب الختم ضمن العدد أعلاه.' : 'Cards that start with a free stamp get finished more often than empty ones. Starter stamps count toward the total above.'}</p>
                    </div>
                    <p className="text-xs text-slate-500 col-span-2">{isRTL ? 'كل مسح لبطاقة القَدْر يضيف ختماً واحداً في اليوم. المكافأة هي العرض أعلاه، وتصل إلى كوبونات الزبون عند اكتمال البطاقة.' : 'Each Gader Pass scan adds one stamp a day. The reward is the offer above, sent to the customer’s coupons when the card is full. Quantity is the number of rewards.'}</p>
                </div>
            )}

            {supportsTimingRules(mechanic, distributionRule) && (
                <div className="space-y-3 rounded-lg border border-slate-200 dark:border-slate-800 p-3" data-testid="timing-rules">
                    <label className="flex items-start gap-2 text-sm cursor-pointer">
                        <input
                            type="checkbox"
                            className="mt-1"
                            data-testid="first-visit-only"
                            checked={rules.first_visit_only === true}
                            onChange={(e) => setRule('first_visit_only', e.target.checked)}
                        />
                        <span>
                            <span className="font-medium block">{isRTL ? 'عرض ترحيبي: لأول زيارة فقط' : 'Welcome offer: first visit only'}</span>
                            <span className="text-xs text-slate-500">{isRTL ? 'يُطبَّق فقط على زبون يزورك لأول مرة.' : 'Applied only to a customer visiting you for the first time.'}</span>
                        </span>
                    </label>
                    <label className="flex items-start gap-2 text-sm cursor-pointer">
                        <input
                            type="checkbox"
                            className="mt-1"
                            data-testid="hours-enabled"
                            checked={!!rules.hours_enabled}
                            onChange={(e) => onChange({ rules: {
                                ...rules,
                                hours_enabled: e.target.checked,
                                hours_from: rules.hours_from ?? 14,
                                hours_to: rules.hours_to ?? 17,
                            } })}
                        />
                        <span>
                            <span className="font-medium block">{isRTL ? 'في ساعات معيّنة فقط (الأوقات الهادئة)' : 'Only at set hours (quiet hours)'}</span>
                            <span className="text-xs text-slate-500">{isRTL ? 'يجذب الزبائن في الأوقات التي يقلّ فيها الإقبال. بتوقيت ليبيا.' : 'Brings customers in when you are quiet. Libya time.'}</span>
                        </span>
                    </label>
                    {rules.hours_enabled && (
                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1">
                                <Label htmlFor="hours-from">{isRTL ? 'من' : 'From'}</Label>
                                <select id="hours-from" className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                                    value={rules.hours_from ?? 14} onChange={(e) => setRule('hours_from', Number(e.target.value))}>
                                    {HOURS.map((h) => <option key={h} value={h}>{hourText(h)}</option>)}
                                </select>
                            </div>
                            <div className="space-y-1">
                                <Label htmlFor="hours-to">{isRTL ? 'إلى' : 'Until'}</Label>
                                <select id="hours-to" className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                                    value={rules.hours_to ?? 17} onChange={(e) => setRule('hours_to', Number(e.target.value))}>
                                    {HOURS.map((h) => <option key={h} value={h}>{hourText(h)}</option>)}
                                </select>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {mechanic === 'tier_perk' && (
                <div className="space-y-2">
                    <Label htmlFor="perk-tier">{isRTL ? 'لأعضاء المستوى' : 'For members at'}</Label>
                    <select
                        id="perk-tier"
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        value={PERK_TIERS.includes(targetTier) ? targetTier : 'GOLD_ONLY'}
                        onChange={(e) => onChange({ targetTier: e.target.value })}
                    >
                        {PERK_TIERS.map((t) => (
                            <option key={t} value={t}>{isRTL ? `${tierName(t)} فما فوق` : `${tierName(t)} and above`}</option>
                        ))}
                    </select>
                    <p className="text-xs text-slate-500">{isRTL ? 'يُطبَّق مرة واحدة في اليوم بعد مسح بطاقة القَدْر.' : 'Applied once a day after you scan their Gader Pass.'}</p>
                </div>
            )}
        </div>
    );
}
