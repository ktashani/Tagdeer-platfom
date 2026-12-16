'use client'

import { useState, useEffect, useRef } from 'react'
import { Grid, MapPin, DollarSign, Lock, Plus, Edit2, Check, X, ChevronRight, Save, Trash2, Users, AlertTriangle, ShieldAlert, Tag, CreditCard } from 'lucide-react'
import { useTagdeer } from '@/context/TagdeerContext'

// Core plans: subscriptions store their internal name, so it stays fixed.
const CORE_PLAN_IDS = ['free', 'pro', 'enterprise']

export default function SettingsPage() {
    const {
        categories: configCategories,
        regions: configRegions,
        shieldPricing: configShieldPricing,
        tierPricing: configTierPricing,
        adminRoles: configAdminRoles,
        refreshConfig,
        supabase,
        showToast,
        loading: configLoading,
        error: configError
    } = useTagdeer()

    const [activeTab, setActiveTab] = useState('categories')
    const [isSaving, setIsSaving] = useState(false)
    const isSavingRef = useRef(false)

    // Local mutable state for editing
    const [categories, setCategories] = useState([])
    const [regions, setRegions] = useState([])
    const [shieldPricing, setShieldPricing] = useState({ trust: 20, fatora: 50 })
    const [tierPricing, setTierPricing] = useState([])
    const [adminUsers, setAdminUsers] = useState([])
    const [paymentGateways, setPaymentGateways] = useState([])

    // Ribbon configuration state
    const RIBBON_COLORS = ['red', 'green', 'blue', 'amber', 'purple', 'pink', 'orange'];
    const [ribbonConfig, setRibbonConfig] = useState({
        addonPrice: 15,
        types: [
            { id: 'discount', label: 'Discount', label_ar: 'خصم', icon: '🏷️' },
            { id: 'announcement', label: 'Announcement', label_ar: 'إعلان', icon: '📢' },
            { id: 'seasonal', label: 'Seasonal', label_ar: 'موسمي', icon: '🎄' },
            { id: 'event', label: 'Event', label_ar: 'فعالية', icon: '🎉' }
        ],
        colors: RIBBON_COLORS
    });

    // Load config from platform_config
    useEffect(() => {
        if (!supabase) return;
        (async () => {
            const { data } = await supabase.from('platform_config').select('value').eq('key', 'ribbon_config').maybeSingle();
            if (data?.value) setRibbonConfig(prev => ({ ...prev, ...data.value }));

            const { data: gatewaysConfig } = await supabase
                .from('platform_config')
                .select('value')
                .eq('key', 'payment_gateways')
                .maybeSingle();
            if (gatewaysConfig?.value) setPaymentGateways(gatewaysConfig.value);
        })();
    }, [supabase]);

    // Inline edit states
    const [editingCategory, setEditingCategory] = useState(null)
    const [newCategoryName, setNewCategoryName] = useState('')

    useEffect(() => {
        // Skip re-sync if we just saved (to prevent overwriting local edits)
        if (isSavingRef.current) return

        // The context now provides the raw objects from the DB.
        if (configCategories?.length > 0) setCategories(configCategories)
        if (configRegions?.length > 0) setRegions(configRegions)
        if (configShieldPricing) setShieldPricing(configShieldPricing)
        if (configTierPricing?.length > 0) setTierPricing(configTierPricing)
    }, [configCategories, configRegions, configShieldPricing, configTierPricing])

    // Load Admins from profiles
    const ADMIN_ROLES_FALLBACK = ['super_admin', 'admin', 'assistant_admin', 'support_agent'];
    useEffect(() => {
        const fetchAdmins = async () => {
            if (!supabase) return
            const rolesToQuery = configAdminRoles || ADMIN_ROLES_FALLBACK;
            const { data, error } = await supabase
                .from('profiles')
                .select('id, full_name, email, role, created_at')
                .in('role', rolesToQuery)

            if (data) setAdminUsers(data)
        }
        if (activeTab === 'admins') fetchAdmins()
    }, [supabase, activeTab, configAdminRoles])

    const saveConfig = async (key, value) => {
        setIsSaving(true)
        isSavingRef.current = true
        try {
            const { error } = await supabase
                .from('platform_config')
                .upsert({ key, value }, { onConflict: 'key' })

            if (error) throw error
            showToast(`${key} updated successfully.`)
            refreshConfig()
        } catch (err) {
            console.error(err)
            showToast(`Failed to update ${key}.`, 'error')
        } finally {
            setIsSaving(false)
            // Delay clearing the flag so the useEffect from refreshConfig has time to fire and be skipped
            setTimeout(() => { isSavingRef.current = false }, 500)
        }
    }

    // --- Category Handlers ---
    const handleAddCategory = () => {
        if (!newCategoryName.trim()) return
        const updated = [...categories, {
            name: newCategoryName.trim(),
            isActive: true,
            requiresReceipt: false,
            basePoints: 5
        }]
        setCategories(updated)
        saveConfig('categories', updated)
        setNewCategoryName('')
    }

    const handleDeleteCategory = (idx) => {
        const updated = categories.filter((_, i) => i !== idx)
        setCategories(updated)
        saveConfig('categories', updated)
    }

    // --- Region Handlers ---
    const handleToggleRegion = (idx) => {
        const updated = [...regions]
        // Currently regions is `['Tripoli', 'Benghazi']`
        // We'll just alert that taking down a region is complex
        showToast('Toggling active status for regions requires a DB schema update.', 'error')
    }

    const handleAddRegion = () => {
        const newRegion = prompt("Enter new city name:")
        if (newRegion) {
            const updated = [...regions, newRegion.trim()]
            setRegions(updated)
            saveConfig('regions', updated)
        }
    }

    const handleDeleteRegion = (idx) => {
        if (confirm("Are you sure? Removing a region will break businesses located there.")) {
            const updated = regions.filter((_, i) => i !== idx)
            setRegions(updated)
            saveConfig('regions', updated)
        }
    }

    // --- Pricing Handlers ---
    const handleSaveShieldPricing = () => {
        saveConfig('shield_pricing', shieldPricing)
    }

    const handleTierChange = (id, field, value) => {
        const updated = tierPricing.map(t => {
            if (t.id === id) {
                if (field === 'features' || field === 'features_ar') {
                    return { ...t, [field]: value.split(',').map(f => f.trim()).filter(Boolean) }
                }

                // Handle nested allocations object
                if (field.startsWith('allocations.')) {
                    const allocField = field.split('.')[1]
                    return {
                        ...t,
                        allocations: {
                            ...t.allocations,
                            [allocField]: value
                        }
                    }
                }

                return { ...t, [field]: value }
            }
            return t
        })
        setTierPricing(updated)
    }

    const handleAddTier = () => {
        const newTier = {
            id: `tier_${Date.now()}`,
            name: 'New Tier',
            name_ar: 'باقة جديدة',
            description: 'Short description for pricing page',
            description_ar: 'الوصف المختصر لصفحة الباقات',
            price: 0,
            price_yearly: 0,
            duration: 'monthly',
            allocations: {
                max_locations: 1,
                max_campaigns: 0,
                max_ribbons: 0,
                max_storefronts: 0,
                max_team: 0,
                gader_points: 5
            },
            features: ['New Feature'],
            features_ar: ['ميزة جديدة'],
            isActive: true,
            isPopular: false
        }
        setTierPricing([...tierPricing, newTier])
    }

    const handleDeleteTier = (tierId) => {
        if (!window.confirm('Are you sure you want to permanently delete this tier? This cannot be undone.')) return
        const updated = tierPricing.filter(t => t.id !== tierId)
        setTierPricing(updated)
        saveConfig('tier_pricing', updated)
    }

    const handleSaveTierPricing = () => {
        // Deduplicate by id before saving — last occurrence wins
        const seen = new Map()
        tierPricing.forEach(t => {
            if (t.id) seen.set(t.id, t)
        })
        const deduped = Array.from(seen.values()).map(t => ({
            ...t,
            isFree: t.price === 0 || t.price === '0'
        }))
        setTierPricing(deduped)
        saveConfig('tier_pricing', deduped)
    }

    const handleSaveRibbonConfig = async () => {
        setIsSaving(true);
        try {
            // Upsert ribbon_config in platform_config
            const { error } = await supabase
                .from('platform_config')
                .upsert({ key: 'ribbon_config', value: ribbonConfig }, { onConflict: 'key' });
            if (error) throw error;
            showToast('Ribbon configuration saved!');
        } catch (err) {
            console.error(err);
            showToast('Failed to save ribbon config.', 'error');
        } finally {
            setIsSaving(false);
        }
    };

    const handleSaveGateways = async () => {
        setIsSaving(true);
        try {
            // Never persist webhook secrets in public platform_config
            const sanitizedGateways = (paymentGateways || []).map((gw) => {
                if (!gw?.config) return gw;
                const { webhook_secret: _removed, ...safeConfig } = gw.config;
                return { ...gw, config: safeConfig };
            });
            const { error } = await supabase
                .from('platform_config')
                .upsert({ key: 'payment_gateways', value: sanitizedGateways }, { onConflict: 'key' });
            if (error) throw error;
            setPaymentGateways(sanitizedGateways);
            showToast('Payment gateways saved!');
        } catch (err) {
            console.error(err);
            showToast('Failed to save gateways.', 'error');
        } finally {
            setIsSaving(false);
        }
    };

    if (configLoading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-950">
                <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-emerald-500"></div>
            </div>
        )
    }

    if (configError) {
        return (
            <div className="min-h-screen flex items-center justify-center flex-col gap-4 bg-slate-950">
                <AlertTriangle className="w-12 h-12 text-red-500" />
                <p className="text-white text-lg">Failed to load configuration: {configError}</p>
                <button onClick={refreshConfig} className="bg-slate-700 text-white px-4 py-2 rounded-lg hover:bg-slate-600 transition-colors">
                    Try Again
                </button>
            </div>
        )
    }

    return (
        <div className="animate-in fade-in duration-500 min-h-[calc(100vh-8rem)] flex flex-col">

            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-5 md:mb-8 shrink-0">
                <div>
                    <h1 className="text-2xl md:text-3xl font-bold text-white tracking-tight">Platform Control Center</h1>
                    <p className="text-slate-400 text-sm md:text-base mt-1">Live configuration impacting the entire Tagdeer ecosystem.</p>
                </div>
            </div>

            <div className="flex flex-col md:flex-row gap-4 md:gap-8 flex-1 min-h-0">

                {/* Navigation: Horizontal scrollable pills on mobile, vertical sidebar on md+ */}
                <div className="w-full md:w-64 flex flex-row md:flex-col gap-2 overflow-x-auto pb-1 md:pb-0 shrink-0">
                    <button
                        onClick={() => setActiveTab('categories')}
                        className={`flex items-center justify-between gap-2 px-3.5 py-2.5 md:p-3 rounded-xl transition-all whitespace-nowrap shrink-0 ${activeTab === 'categories' ? 'bg-slate-800 text-white font-semibold border border-emerald-500/40 md:border-0 md:border-l-4 md:border-emerald-500 shadow-md' : 'bg-slate-900/60 md:bg-transparent text-slate-400 hover:bg-slate-800/50 hover:text-slate-200 border border-slate-800 md:border-0 md:border-l-4 md:border-transparent'}`}
                    >
                        <div className="flex items-center gap-2.5 text-sm"><Grid className="w-4 h-4 md:w-5 md:h-5" /> Categories</div>
                        {activeTab === 'categories' && <ChevronRight className="hidden md:block w-4 h-4 text-slate-500" />}
                    </button>

                    <button
                        onClick={() => setActiveTab('locations')}
                        className={`flex items-center justify-between gap-2 px-3.5 py-2.5 md:p-3 rounded-xl transition-all whitespace-nowrap shrink-0 ${activeTab === 'locations' ? 'bg-slate-800 text-white font-semibold border border-emerald-500/40 md:border-0 md:border-l-4 md:border-emerald-500 shadow-md' : 'bg-slate-900/60 md:bg-transparent text-slate-400 hover:bg-slate-800/50 hover:text-slate-200 border border-slate-800 md:border-0 md:border-l-4 md:border-transparent'}`}
                    >
                        <div className="flex items-center gap-2.5 text-sm"><MapPin className="w-4 h-4 md:w-5 md:h-5" /> Regions</div>
                        {activeTab === 'locations' && <ChevronRight className="hidden md:block w-4 h-4 text-slate-500" />}
                    </button>

                    <button
                        onClick={() => setActiveTab('pricing')}
                        className={`flex items-center justify-between gap-2 px-3.5 py-2.5 md:p-3 rounded-xl transition-all whitespace-nowrap shrink-0 ${activeTab === 'pricing' ? 'bg-slate-800 text-white font-semibold border border-emerald-500/40 md:border-0 md:border-l-4 md:border-emerald-500 shadow-md' : 'bg-slate-900/60 md:bg-transparent text-slate-400 hover:bg-slate-800/50 hover:text-slate-200 border border-slate-800 md:border-0 md:border-l-4 md:border-transparent'}`}
                    >
                        <div className="flex items-center gap-2.5 text-sm"><DollarSign className="w-4 h-4 md:w-5 md:h-5" /> Pricing & Tiers</div>
                        {activeTab === 'pricing' && <ChevronRight className="hidden md:block w-4 h-4 text-slate-500" />}
                    </button>

                    <button
                        onClick={() => setActiveTab('admins')}
                        className={`flex items-center justify-between gap-2 px-3.5 py-2.5 md:p-3 rounded-xl transition-all whitespace-nowrap shrink-0 ${activeTab === 'admins' ? 'bg-slate-800 text-white font-semibold border border-emerald-500/40 md:border-0 md:border-l-4 md:border-emerald-500 shadow-md' : 'bg-slate-900/60 md:bg-transparent text-slate-400 hover:bg-slate-800/50 hover:text-slate-200 border border-slate-800 md:border-0 md:border-l-4 md:border-transparent'}`}
                    >
                        <div className="flex items-center gap-2.5 text-sm"><Lock className="w-4 h-4 md:w-5 md:h-5" /> Admin Access</div>
                        {activeTab === 'admins' && <ChevronRight className="hidden md:block w-4 h-4 text-slate-500" />}
                    </button>

                    <button
                        onClick={() => setActiveTab('gateways')}
                        className={`flex items-center justify-between gap-2 px-3.5 py-2.5 md:p-3 rounded-xl transition-all whitespace-nowrap shrink-0 ${activeTab === 'gateways' ? 'bg-slate-800 text-white font-semibold border border-emerald-500/40 md:border-0 md:border-l-4 md:border-emerald-500 shadow-md' : 'bg-slate-900/60 md:bg-transparent text-slate-400 hover:bg-slate-800/50 hover:text-slate-200 border border-slate-800 md:border-0 md:border-l-4 md:border-transparent'}`}
                    >
                        <div className="flex items-center gap-2.5 text-sm"><CreditCard className="w-4 h-4 md:w-5 md:h-5" /> Payment Gateways</div>
                        {activeTab === 'gateways' && <ChevronRight className="hidden md:block w-4 h-4 text-slate-500" />}
                    </button>
                </div>

                {/* Main Content Area */}
                <div className="flex-1 bg-slate-800/30 border border-slate-700/50 rounded-2xl flex flex-col w-full min-h-[480px] md:h-[600px] md:overflow-hidden">

                    {/* Categories Tab */}
                    {activeTab === 'categories' && (
                        <div className="flex flex-col h-full animate-in fade-in slide-in-from-bottom-4 duration-300">
                            <div className="p-4 md:p-6 border-b border-slate-700/50 flex flex-col sm:flex-row justify-between sm:items-center gap-4 bg-slate-800/50 shrink-0">
                                <div>
                                    <h2 className="text-lg md:text-xl font-bold text-white">Business Categories</h2>
                                    <p className="text-xs md:text-sm text-slate-400 mt-1">These propagate to the Add Business and Discover filters.</p>
                                </div>
                                <div className="flex gap-2 w-full sm:w-auto">
                                    <input
                                        type="text"
                                        placeholder="New Category Name"
                                        value={newCategoryName}
                                        onChange={e => setNewCategoryName(e.target.value)}
                                        className="flex-1 sm:w-48 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                                    />
                                    <button
                                        onClick={handleAddCategory}
                                        disabled={isSaving || !newCategoryName.trim()}
                                        className="bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-white px-4 py-2 rounded-xl transition-colors flex items-center gap-1.5 text-sm font-semibold shrink-0"
                                    >
                                        <Plus className="w-4 h-4" /> Add
                                    </button>
                                </div>
                            </div>
                            <div className="p-4 md:p-6 overflow-y-auto flex-1">
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">
                                    {categories.map((cat, idx) => {
                                        const name = typeof cat === 'string' ? cat : cat.name;
                                        const isActive = typeof cat === 'string' ? true : cat.isActive;

                                        return (
                                            <div key={idx} className={`bg-slate-900 border ${isActive ? 'border-slate-700' : 'border-red-900/50 opacity-60'} rounded-xl p-4 flex items-center justify-between group`}>
                                                <div className="flex items-center gap-2 min-w-0">
                                                    <span className="font-semibold text-white truncate">{name}</span>
                                                    {!isActive && <span className="text-[10px] bg-red-500/20 text-red-500 px-1.5 py-0.5 rounded uppercase font-bold shrink-0">Inactive</span>}
                                                </div>
                                                <div className="flex items-center gap-2 shrink-0">
                                                    <button
                                                        onClick={() => {
                                                            const updated = [...categories];
                                                            if (typeof updated[idx] === 'string') {
                                                                updated[idx] = { name: updated[idx], isActive: false };
                                                            } else {
                                                                updated[idx] = { ...updated[idx], isActive: !updated[idx].isActive };
                                                            }
                                                            setCategories(updated);
                                                            saveConfig('categories', updated);
                                                        }}
                                                        className={`text-xs px-2.5 py-1.5 rounded-lg border transition-colors ${isActive ? 'border-red-500/50 text-red-400 hover:bg-red-500/10' : 'border-emerald-500/50 text-emerald-400 hover:bg-emerald-500/10'}`}
                                                    >
                                                        {isActive ? 'Disable' : 'Enable'}
                                                    </button>
                                                    <button
                                                        onClick={() => handleDeleteCategory(idx)}
                                                        aria-label={`Delete ${name}`}
                                                        className="p-1.5 text-slate-400 hover:text-red-400 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Locations Tab */}
                    {activeTab === 'locations' && (
                        <div className="flex flex-col h-full animate-in fade-in slide-in-from-bottom-4 duration-300">
                            <div className="p-6 border-b border-slate-700/50 flex justify-between items-center bg-slate-800/50 shrink-0">
                                <div>
                                    <h2 className="text-xl font-bold text-white">Regions & Cities</h2>
                                    <p className="text-sm text-slate-400 mt-1">Manage active operational zones. Edits here update all dropdowns.</p>
                                </div>
                                <button onClick={handleAddRegion} className="bg-emerald-500 hover:bg-emerald-400 text-white px-4 py-2 rounded-lg flex items-center gap-2 text-sm font-semibold">
                                    <Plus className="w-4 h-4" /> Add City
                                </button>
                            </div>
                            <div className="p-6 overflow-y-auto flex-1">
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                    {regions.map((loc, idx) => {
                                        const name = typeof loc === 'string' ? loc : loc.name;
                                        const isActive = typeof loc === 'string' ? true : loc.isActive;

                                        return (
                                            <div key={idx} className={`bg-slate-900 border ${isActive ? 'border-slate-700' : 'border-red-900/50 opacity-60'} rounded-xl p-5 flex justify-between items-center`}>
                                                <div className="flex flex-col gap-1">
                                                    <h3 className="font-semibold text-white text-lg">{name}</h3>
                                                    {!isActive && <span className="text-[10px] bg-red-500/20 text-red-500 px-1.5 py-0.5 rounded uppercase font-bold w-fit">Inactive</span>}
                                                </div>
                                                <div className="flex items-center gap-3">
                                                    <button
                                                        onClick={() => {
                                                            const updated = [...regions];
                                                            if (typeof updated[idx] === 'string') {
                                                                updated[idx] = { name: updated[idx], isActive: false };
                                                            } else {
                                                                updated[idx] = { ...updated[idx], isActive: !updated[idx].isActive };
                                                            }
                                                            setRegions(updated);
                                                            saveConfig('regions', updated);
                                                        }}
                                                        className={`text-xs px-2 py-1 rounded border transition-colors ${isActive ? 'border-red-500/50 text-red-400 hover:bg-red-500/10' : 'border-emerald-500/50 text-emerald-400 hover:bg-emerald-500/10'}`}
                                                    >
                                                        {isActive ? 'Disable' : 'Enable'}
                                                    </button>
                                                    <button
                                                        onClick={() => handleDeleteRegion(idx)}
                                                        className="text-slate-500 hover:text-red-400"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Pricing Tab */}
                    {activeTab === 'pricing' && (
                        <div className="flex flex-col h-full animate-in fade-in slide-in-from-bottom-4 duration-300">
                            <div className="p-6 border-b border-slate-700/50 bg-slate-800/50 shrink-0">
                                <h2 className="text-xl font-bold text-white">Global Pricing Configuration</h2>
                                <p className="text-sm text-slate-400 mt-1">Changes apply immediately to new checkouts. Existing subscriptions are grandfathered.</p>
                            </div>
                            <div className="p-6 overflow-y-auto flex-1 space-y-8">

                                {/* Shields */}
                                <div className="bg-slate-900/50 border border-slate-700 rounded-xl p-6">
                                    <h3 className="text-lg font-bold text-white mb-4 flex items-center justify-between">
                                        Shield Upgrades (LYD)
                                        <button onClick={handleSaveShieldPricing} disabled={isSaving} className="text-emerald-400 hover:text-emerald-300 text-sm flex items-center gap-1">
                                            <Save className="w-4 h-4" /> Save Shields
                                        </button>
                                    </h3>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="bg-slate-800 border border-slate-700 rounded-lg p-4">
                                            <label className="text-sm text-slate-400 block mb-2">Trust Shield (Level 1)</label>
                                            <input
                                                type="number"
                                                value={shieldPricing.trust}
                                                onChange={e => setShieldPricing({ ...shieldPricing, trust: parseInt(e.target.value) || 0 })}
                                                className="w-full bg-slate-900 border border-slate-600 rounded p-2 text-white text-xl font-bold"
                                            />
                                        </div>
                                        <div className="bg-slate-800 border border-slate-700 rounded-lg p-4">
                                            <label className="text-sm text-slate-400 block mb-2">Fatora Shield (Level 2)</label>
                                            <input
                                                type="number"
                                                value={shieldPricing.fatora}
                                                onChange={e => setShieldPricing({ ...shieldPricing, fatora: parseInt(e.target.value) || 0 })}
                                                className="w-full bg-slate-900 border border-slate-600 rounded p-2 text-white text-xl font-bold"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Tiers */}
                                <div className="bg-slate-900/50 border border-slate-700 rounded-xl p-6">
                                    <h3 className="text-lg font-bold text-white mb-4 flex items-center justify-between">
                                        Subscription Tiers (LYD)
                                        <div className="flex items-center gap-4">
                                            <button onClick={handleAddTier} className="text-emerald-400 hover:text-emerald-300 text-sm flex items-center gap-1">
                                                <Plus className="w-4 h-4" /> Add Tier
                                            </button>
                                            <button onClick={handleSaveTierPricing} disabled={isSaving} className="bg-emerald-500 hover:bg-emerald-400 text-white px-3 py-1 rounded text-sm font-bold flex items-center gap-1">
                                                <Save className="w-4 h-4" /> Save Tiers
                                            </button>
                                        </div>
                                    </h3>
                                    <div className="space-y-4">
                                        {tierPricing.map(tier => (
                                            <div key={tier.id} className={`flex flex-col gap-4 bg-slate-800 border ${tier.isActive ? 'border-slate-700' : 'border-red-900/50 opacity-60'} rounded-lg p-5`}>
                                                <div className="flex flex-col md:flex-row justify-between gap-4">
                                                    <div className="flex-1 space-y-3">
                                                        <div className="flex items-center gap-2">
                                                            <input
                                                                type="text"
                                                                value={tier.name}
                                                                onChange={e => handleTierChange(tier.id, 'name', e.target.value)}
                                                                readOnly={CORE_PLAN_IDS.includes(tier.id)}
                                                                title={CORE_PLAN_IDS.includes(tier.id) ? 'Internal name of a core plan. Subscriptions store it, so it cannot change.' : 'Internal name'}
                                                                className={`bg-slate-900 border border-slate-700 rounded px-2 py-1 font-bold text-lg focus:outline-none focus:ring-1 focus:ring-emerald-500 ${CORE_PLAN_IDS.includes(tier.id) ? 'text-slate-400 cursor-not-allowed' : 'text-white'}`}
                                                                placeholder="Internal name"
                                                            />
                                                            <input
                                                                type="text"
                                                                value={tier.label || ''}
                                                                onChange={e => handleTierChange(tier.id, 'label', e.target.value)}
                                                                className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-white text-sm focus:outline-none focus:ring-1 focus:ring-emerald-500"
                                                                placeholder="Shown to shops as (EN)"
                                                            />
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            <input
                                                                type="text"
                                                                value={tier.name_ar || ''}
                                                                onChange={e => handleTierChange(tier.id, 'name_ar', e.target.value)}
                                                                className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-white font-bold text-lg focus:outline-none focus:ring-1 focus:ring-emerald-500"
                                                                dir="rtl"
                                                                placeholder="اسم الباقة (AR)"
                                                            />
                                                            <button
                                                                onClick={() => handleTierChange(tier.id, 'isPopular', !tier.isPopular)}
                                                                className={`text-[10px] px-2 py-0.5 rounded uppercase font-bold transition-colors ${tier.isPopular ? 'bg-amber-500 text-white' : 'bg-slate-700 text-slate-400 hover:text-slate-200'}`}
                                                            >
                                                                {tier.isPopular ? 'Popular' : 'Mark Popular'}
                                                            </button>
                                                        </div>
                                                        <div className="space-y-1">
                                                            <label className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">Description (EN)</label>
                                                            <input
                                                                type="text"
                                                                value={tier.description || ''}
                                                                onChange={e => handleTierChange(tier.id, 'description', e.target.value)}
                                                                className="w-full bg-slate-900 border border-slate-700 rounded p-2 text-xs text-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                                                                placeholder="Short description for pricing page"
                                                            />
                                                        </div>
                                                        <div className="space-y-1">
                                                            <label className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">Description (AR)</label>
                                                            <input
                                                                type="text"
                                                                value={tier.description_ar || ''}
                                                                onChange={e => handleTierChange(tier.id, 'description_ar', e.target.value)}
                                                                className="w-full bg-slate-900 border border-slate-700 rounded p-2 text-xs text-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                                                                dir="rtl"
                                                                placeholder="الوصف المختصر لصفحة الباقات"
                                                            />
                                                        </div>
                                                        <div className="space-y-1">
                                                            <label className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">Features (comma separated)</label>
                                                            <textarea
                                                                value={tier.features?.join(', ') || ''}
                                                                onChange={e => handleTierChange(tier.id, 'features', e.target.value)}
                                                                className="w-full bg-slate-900 border border-slate-700 rounded p-2 text-xs text-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500 min-h-[60px]"
                                                                placeholder="Feature 1, Feature 2, Feature 3"
                                                            />
                                                        </div>
                                                        <div className="space-y-1">
                                                            <label className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">Features AR (comma separated)</label>
                                                            <textarea
                                                                value={tier.features_ar?.join(', ') || ''}
                                                                onChange={e => handleTierChange(tier.id, 'features_ar', e.target.value)}
                                                                className="w-full bg-slate-900 border border-slate-700 rounded p-2 text-xs text-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-500 min-h-[60px]"
                                                                dir="rtl"
                                                                placeholder="الميزة ١، الميزة ٢، الميزة ٣"
                                                            />
                                                        </div>
                                                        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 bg-slate-900/50 p-3 rounded border border-slate-700/50 mt-2">
                                                            <div className="space-y-1">
                                                                <label className="text-[9px] text-slate-500 uppercase font-bold tracking-wider block" title="-1 for Unlimited">Max Locations</label>
                                                                <input
                                                                    type="number"
                                                                    value={tier.allocations?.max_locations ?? 1}
                                                                    onChange={e => handleTierChange(tier.id, 'allocations.max_locations', parseInt(e.target.value) || 0)}
                                                                    className="w-full bg-slate-900 border border-slate-600 rounded p-1.5 text-slate-300 text-xs focus:outline-none focus:border-emerald-500"
                                                                />
                                                            </div>
                                                            <div className="space-y-1">
                                                                <label className="text-[9px] text-slate-500 uppercase font-bold tracking-wider block" title="-1 for Unlimited">Team Members</label>
                                                                <input
                                                                    type="number"
                                                                    value={tier.allocations?.max_team ?? 0}
                                                                    onChange={e => handleTierChange(tier.id, 'allocations.max_team', parseInt(e.target.value) || 0)}
                                                                    className="w-full bg-slate-900 border border-slate-600 rounded p-1.5 text-slate-300 text-xs focus:outline-none focus:border-emerald-500"
                                                                />
                                                            </div>
                                                            <div className="space-y-1">
                                                                <label className="text-[9px] text-slate-500 uppercase font-bold tracking-wider block" title="-1 for Unlimited">Campaigns</label>
                                                                <input
                                                                    type="number"
                                                                    value={tier.allocations?.max_campaigns ?? 0}
                                                                    onChange={e => handleTierChange(tier.id, 'allocations.max_campaigns', parseInt(e.target.value) || 0)}
                                                                    className="w-full bg-slate-900 border border-slate-600 rounded p-1.5 text-slate-300 text-xs focus:outline-none focus:border-emerald-500"
                                                                />
                                                            </div>
                                                            <div className="space-y-1">
                                                                <label className="text-[9px] text-slate-500 uppercase font-bold tracking-wider block" title="-1 for Unlimited">Max Storefronts</label>
                                                                <input
                                                                    type="number"
                                                                    value={tier.allocations?.max_storefronts ?? 0}
                                                                    onChange={e => handleTierChange(tier.id, 'allocations.max_storefronts', parseInt(e.target.value) || 0)}
                                                                    className="w-full bg-slate-900 border border-slate-600 rounded p-1.5 text-slate-300 text-xs focus:outline-none focus:border-emerald-500"
                                                                />
                                                            </div>
                                                            <div className="space-y-1">
                                                                <label className="text-[9px] text-slate-500 uppercase font-bold tracking-wider block">Gader Pts / Scan</label>
                                                                <input
                                                                    type="number"
                                                                    value={tier.allocations?.gader_points ?? 5}
                                                                    onChange={e => handleTierChange(tier.id, 'allocations.gader_points', parseInt(e.target.value) || 0)}
                                                                    className="w-full bg-slate-900 border border-slate-600 rounded p-1.5 text-slate-300 text-xs focus:outline-none focus:border-emerald-500"
                                                                />
                                                            </div>
                                                            <div className="space-y-1">
                                                                <label className="text-[9px] text-slate-500 uppercase font-bold tracking-wider block">Ribbons</label>
                                                                <input
                                                                    type="number"
                                                                    value={tier.allocations?.max_ribbons ?? 0}
                                                                    onChange={e => handleTierChange(tier.id, 'allocations.max_ribbons', parseInt(e.target.value) || 0)}
                                                                    className="w-full bg-slate-900 border border-slate-600 rounded p-1.5 text-slate-300 text-xs focus:outline-none focus:border-emerald-500"
                                                                />
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div className="shrink-0 flex flex-col items-end gap-3">
                                                        <div className="flex items-center gap-2">
                                                            <input
                                                                type="number"
                                                                value={tier.price}
                                                                onChange={e => handleTierChange(tier.id, 'price', parseInt(e.target.value) || 0)}
                                                                className="w-24 bg-slate-900 border border-slate-600 rounded p-2 text-xl font-bold text-right text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                                                            />
                                                            <span className="text-slate-400 font-bold">LYD / mo</span>
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            <input
                                                                type="number"
                                                                value={tier.price_yearly ?? 0}
                                                                onChange={e => handleTierChange(tier.id, 'price_yearly', parseInt(e.target.value) || 0)}
                                                                className="w-24 bg-slate-900 border border-slate-600 rounded p-1.5 text-base font-bold text-right text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                                                                title="0 = 10 months of the monthly price"
                                                            />
                                                            <span className="text-slate-400 text-sm font-bold">LYD / yr</span>
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            <button
                                                                onClick={() => handleTierChange(tier.id, 'isActive', !tier.isActive)}
                                                                className={`text-xs px-3 py-1.5 rounded font-bold transition-all ${tier.isActive ? 'bg-red-500/10 text-red-400 hover:bg-red-500/20' : 'bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20'}`}
                                                            >
                                                                {tier.isActive ? 'Disable' : 'Enable'}
                                                            </button>
                                                            {!CORE_PLAN_IDS.includes(tier.id) && (
                                                            <button
                                                                onClick={() => handleDeleteTier(tier.id)}
                                                                className="text-xs px-3 py-1.5 rounded font-bold bg-red-500/10 text-red-400 hover:bg-red-500/30 transition-all flex items-center gap-1"
                                                            >
                                                                <Trash2 className="w-3 h-3" /> Delete
                                                            </button>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {/* Ribbon Addon & Types */}
                                <div className="bg-slate-900/50 border border-slate-700 rounded-xl p-6">
                                    <h3 className="text-lg font-bold text-white mb-4 flex items-center justify-between">
                                        <span className="flex items-center gap-2"><Tag className="w-5 h-5 text-amber-400" /> Ribbon Addon & Types</span>
                                        <button onClick={handleSaveRibbonConfig} disabled={isSaving} className="text-emerald-400 hover:text-emerald-300 text-sm flex items-center gap-1">
                                            <Save className="w-4 h-4" /> Save Ribbons
                                        </button>
                                    </h3>
                                    <p className="text-xs text-slate-400 mb-4">Merchants can purchase ribbons as standalone addons or use tier allocations. 1 active ribbon per business at a time.</p>

                                    {/* Addon Price */}
                                    <div className="bg-slate-800 border border-slate-700 rounded-lg p-4 mb-4">
                                        <label className="text-sm text-slate-400 block mb-2">Ribbon Addon Price (LYD / month)</label>
                                        <input
                                            type="number"
                                            value={ribbonConfig.addonPrice}
                                            onChange={e => setRibbonConfig(prev => ({ ...prev, addonPrice: parseInt(e.target.value) || 0 }))}
                                            className="w-32 bg-slate-900 border border-slate-600 rounded p-2 text-white text-xl font-bold"
                                        />
                                    </div>

                                    {/* Ribbon Types */}
                                    <div className="space-y-3">
                                        <div className="flex justify-between items-center">
                                            <label className="text-sm font-semibold text-slate-300">Available Ribbon Types</label>
                                            <button
                                                onClick={() => {
                                                    const newType = { id: `custom_${Date.now()}`, label: 'New Type', label_ar: 'نوع جديد', icon: '🏷️' };
                                                    setRibbonConfig(prev => ({ ...prev, types: [...prev.types, newType] }));
                                                }}
                                                className="text-emerald-400 hover:text-emerald-300 text-xs flex items-center gap-1"
                                            >
                                                <Plus className="w-3 h-3" /> Add Type
                                            </button>
                                        </div>
                                        {ribbonConfig.types.map((type, idx) => (
                                            <div key={type.id} className="flex items-center gap-3 bg-slate-800 border border-slate-700 rounded-lg p-3">
                                                <input
                                                    type="text"
                                                    value={type.icon}
                                                    onChange={e => {
                                                        const updated = [...ribbonConfig.types];
                                                        updated[idx] = { ...updated[idx], icon: e.target.value };
                                                        setRibbonConfig(prev => ({ ...prev, types: updated }));
                                                    }}
                                                    className="w-12 bg-slate-900 border border-slate-600 rounded p-1.5 text-center text-lg"
                                                />
                                                <input
                                                    type="text"
                                                    value={type.label}
                                                    onChange={e => {
                                                        const updated = [...ribbonConfig.types];
                                                        updated[idx] = { ...updated[idx], label: e.target.value };
                                                        setRibbonConfig(prev => ({ ...prev, types: updated }));
                                                    }}
                                                    className="flex-1 bg-slate-900 border border-slate-600 rounded p-1.5 text-slate-300 text-sm"
                                                    placeholder="Type name (EN)"
                                                />
                                                <input
                                                    type="text"
                                                    value={type.label_ar}
                                                    onChange={e => {
                                                        const updated = [...ribbonConfig.types];
                                                        updated[idx] = { ...updated[idx], label_ar: e.target.value };
                                                        setRibbonConfig(prev => ({ ...prev, types: updated }));
                                                    }}
                                                    className="flex-1 bg-slate-900 border border-slate-600 rounded p-1.5 text-slate-300 text-sm"
                                                    dir="rtl"
                                                    placeholder="الاسم بالعربية"
                                                />
                                                <button
                                                    onClick={() => {
                                                        setRibbonConfig(prev => ({ ...prev, types: prev.types.filter((_, i) => i !== idx) }));
                                                    }}
                                                    className="text-slate-500 hover:text-red-400"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                        ))}
                                    </div>

                                    {/* Available Colors */}
                                    <div className="mt-4">
                                        <label className="text-sm font-semibold text-slate-300 block mb-2">Available Colors</label>
                                        <div className="flex gap-2 flex-wrap">
                                            {RIBBON_COLORS.map(color => {
                                                const colorMap = {
                                                    red: 'bg-red-500', green: 'bg-emerald-500', blue: 'bg-blue-500',
                                                    amber: 'bg-amber-500', purple: 'bg-purple-500', pink: 'bg-pink-500', orange: 'bg-orange-500'
                                                };
                                                return (
                                                    <div key={color} className={`w-8 h-8 rounded-full ${colorMap[color]} border-2 border-slate-600 flex items-center justify-center text-white text-[10px] font-bold uppercase`} title={color}>
                                                        {color.charAt(0)}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                </div>

                            </div>
                        </div>
                    )}

                    {/* Admins Tab */}
                    {activeTab === 'admins' && (
                        <div className="flex flex-col h-full animate-in fade-in slide-in-from-bottom-4 duration-300">
                            <div className="p-6 border-b border-slate-700/50 flex justify-between items-center bg-slate-800/50 shrink-0">
                                <div>
                                    <h2 className="text-xl font-bold text-white">Staff Access Control</h2>
                                    <p className="text-sm text-slate-400 mt-1">Users with elevated platform privileges based on `profiles.role`.</p>
                                </div>
                            </div>
                            <div className="overflow-y-auto flex-1">
                                <table className="w-full text-left text-sm text-slate-400">
                                    <thead className="text-xs uppercase bg-slate-800/80 border-b border-slate-700/50 sticky top-0">
                                        <tr>
                                            <th scope="col" className="px-6 py-4 font-medium text-slate-300">User</th>
                                            <th scope="col" className="px-6 py-4 font-medium text-slate-300">Role</th>
                                            <th scope="col" className="px-6 py-4 font-medium text-slate-300">Last Setup</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-700/50">
                                        {adminUsers.map(admin => (
                                            <tr key={admin.id} className="hover:bg-slate-900/50 transition-colors">
                                                <td className="px-6 py-4">
                                                    <div className="font-medium text-white">{admin.full_name || 'Unnamed'}</div>
                                                    <div className="text-xs text-slate-500">{admin.email}</div>
                                                </td>
                                                <td className="px-6 py-4">
                                                    <span className={`px-2 py-1 rounded text-[10px] uppercase tracking-wider font-bold ${admin.role === 'super_admin' ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                                                        : admin.role === 'admin' ? 'bg-purple-500/10 text-purple-400 border border-purple-500/20'
                                                            : admin.role === 'assistant_admin' ? 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20'
                                                                : 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20'
                                                        }`}>
                                                        {admin.role.replace('_', ' ')}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4 text-slate-500">{new Date(admin.updated_at || Date.now()).toLocaleDateString()}</td>
                                            </tr>
                                        ))}
                                        {adminUsers.length === 0 && (
                                            <tr>
                                                <td colSpan={3} className="text-center py-8 text-slate-500">No admin users found.</td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                            <div className="p-4 border-t border-slate-700/50 bg-slate-900 text-xs text-slate-500 text-center">
                                Use the main Users tab to modify someone's role to Super Admin, Admin, Assistant Admin, or Support Agent.
                            </div>
                        </div>
                    )}

                    {/* Gateways Tab */}
                    {activeTab === 'gateways' && (
                        <div className="flex flex-col h-full animate-in fade-in slide-in-from-bottom-4 duration-300">
                            <div className="p-6 border-b border-slate-700/50 flex justify-between items-center bg-slate-800/50 shrink-0">
                                <div>
                                    <h2 className="text-xl font-bold text-white">Payment Gateways</h2>
                                    <p className="text-sm text-slate-400 mt-1">Configure merchant subscription billing gateways.</p>
                                </div>
                                <button 
                                    onClick={handleSaveGateways} 
                                    disabled={isSaving} 
                                    className="bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-white px-4 py-2 rounded-lg transition-colors flex items-center gap-2 text-sm font-semibold"
                                >
                                    <Save className="w-4 h-4" /> Save Gateways
                                </button>
                            </div>
                            <div className="p-6 overflow-y-auto flex-1 space-y-6">
                                {paymentGateways && paymentGateways.map((gw, idx) => (
                                    <div key={gw.id} className={`bg-slate-900 border ${gw.isActive ? 'border-slate-700' : 'border-slate-800/50 opacity-60'} rounded-xl p-5 space-y-4`}>
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-3">
                                                <span className="text-2xl">
                                                    {gw.type === 'manual' ? '🏦' : gw.type === 'crypto' ? '🪙' : '💳'}
                                                </span>
                                                <div>
                                                    <h3 className="font-bold text-white text-lg">{gw.name}</h3>
                                                    <span className="text-xs text-slate-500 font-mono">ID: {gw.id} • Currency: {gw.currency}</span>
                                                </div>
                                            </div>
                                            <button
                                                onClick={() => {
                                                    const updated = [...paymentGateways];
                                                    updated[idx] = { ...gw, isActive: !gw.isActive };
                                                    setPaymentGateways(updated);
                                                }}
                                                className={`text-xs px-3 py-1.5 rounded font-bold border transition-colors ${gw.isActive ? 'border-amber-500/50 text-amber-400 bg-amber-500/10 hover:bg-amber-500/20' : 'border-emerald-500/50 text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20'}`}
                                            >
                                                {gw.isActive ? 'Disable' : 'Enable'}
                                            </button>
                                        </div>

                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-800">
                                            <div className="space-y-1">
                                                <label className="text-xs text-slate-400 font-semibold">Display Name (EN)</label>
                                                <input
                                                    type="text"
                                                    value={gw.name}
                                                    onChange={e => {
                                                        const updated = [...paymentGateways];
                                                        updated[idx] = { ...gw, name: e.target.value };
                                                        setPaymentGateways(updated);
                                                    }}
                                                    className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-sm text-white focus:outline-none focus:border-emerald-500"
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <label className="text-xs text-slate-400 font-semibold">Display Name (AR)</label>
                                                <input
                                                    type="text"
                                                    value={gw.name_ar || ''}
                                                    onChange={e => {
                                                        const updated = [...paymentGateways];
                                                        updated[idx] = { ...gw, name_ar: e.target.value };
                                                        setPaymentGateways(updated);
                                                    }}
                                                    className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-sm text-white focus:outline-none focus:border-emerald-500 text-right"
                                                    dir="rtl"
                                                />
                                            </div>
                                        </div>

                                        {/* Configuration Details based on type */}
                                        <div className="bg-slate-950 p-4 rounded-lg space-y-3">
                                            <h4 className="text-xs font-bold text-slate-500 uppercase tracking-widest">Gateway Configuration</h4>
                                            
                                            {gw.type === 'manual' && (
                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                    <div className="space-y-1">
                                                        <label className="text-[10px] text-slate-400">Bank Name</label>
                                                        <input
                                                            type="text"
                                                            value={gw.config?.bank_name || ''}
                                                            onChange={e => {
                                                                const updated = [...paymentGateways];
                                                                updated[idx] = { ...gw, config: { ...gw.config, bank_name: e.target.value } };
                                                                setPaymentGateways(updated);
                                                            }}
                                                            className="w-full bg-slate-900 border border-slate-700 rounded p-1.5 text-xs text-white"
                                                        />
                                                    </div>
                                                    <div className="space-y-1">
                                                        <label className="text-[10px] text-slate-400">Account Number</label>
                                                        <input
                                                            type="text"
                                                            value={gw.config?.account_number || ''}
                                                            onChange={e => {
                                                                const updated = [...paymentGateways];
                                                                updated[idx] = { ...gw, config: { ...gw.config, account_number: e.target.value } };
                                                                setPaymentGateways(updated);
                                                            }}
                                                            className="w-full bg-slate-900 border border-slate-700 rounded p-1.5 text-xs text-white font-mono"
                                                        />
                                                    </div>
                                                    <div className="space-y-1 md:col-span-2">
                                                        <label className="text-[10px] text-slate-400">Instructions (EN)</label>
                                                        <textarea
                                                            value={gw.config?.instructions || ''}
                                                            onChange={e => {
                                                                const updated = [...paymentGateways];
                                                                updated[idx] = { ...gw, config: { ...gw.config, instructions: e.target.value } };
                                                                setPaymentGateways(updated);
                                                            }}
                                                            className="w-full bg-slate-900 border border-slate-700 rounded p-1.5 text-xs text-white min-h-[60px]"
                                                        />
                                                    </div>
                                                    <div className="space-y-1 md:col-span-2">
                                                        <label className="text-[10px] text-slate-400">Instructions (AR)</label>
                                                        <textarea
                                                            value={gw.config?.instructions_ar || ''}
                                                            onChange={e => {
                                                                const updated = [...paymentGateways];
                                                                updated[idx] = { ...gw, config: { ...gw.config, instructions_ar: e.target.value } };
                                                                setPaymentGateways(updated);
                                                            }}
                                                            className="w-full bg-slate-900 border border-slate-700 rounded p-1.5 text-xs text-white min-h-[60px] text-right"
                                                            dir="rtl"
                                                        />
                                                    </div>
                                                </div>
                                            )}

                                            {gw.type === 'crypto' && (
                                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                                    <div className="space-y-1">
                                                        <label className="text-[10px] text-slate-400">Crypto Network</label>
                                                        <input
                                                            type="text"
                                                            value={gw.config?.network || ''}
                                                            onChange={e => {
                                                                const updated = [...paymentGateways];
                                                                updated[idx] = { ...gw, config: { ...gw.config, network: e.target.value } };
                                                                setPaymentGateways(updated);
                                                            }}
                                                            className="w-full bg-slate-900 border border-slate-700 rounded p-1.5 text-xs text-white"
                                                        />
                                                    </div>
                                                    <div className="space-y-1 md:col-span-2">
                                                        <label className="text-[10px] text-slate-400">Wallet Address (TRC-20)</label>
                                                        <input
                                                            type="text"
                                                            value={gw.config?.wallet_address || ''}
                                                            onChange={e => {
                                                                const updated = [...paymentGateways];
                                                                updated[idx] = { ...gw, config: { ...gw.config, wallet_address: e.target.value } };
                                                                setPaymentGateways(updated);
                                                            }}
                                                            className="w-full bg-slate-900 border border-slate-700 rounded p-1.5 text-xs text-white font-mono"
                                                        />
                                                    </div>
                                                    <div className="space-y-1">
                                                        <label className="text-[10px] text-slate-400">Exchange Rate (LYD per 1 USDT)</label>
                                                        <input
                                                            type="number"
                                                            step="0.01"
                                                            value={gw.config?.exchange_rate_lyd_per_usdt || 6.2}
                                                            onChange={e => {
                                                                const updated = [...paymentGateways];
                                                                updated[idx] = { ...gw, config: { ...gw.config, exchange_rate_lyd_per_usdt: parseFloat(e.target.value) || 0 } };
                                                                setPaymentGateways(updated);
                                                            }}
                                                            className="w-full bg-slate-900 border border-slate-700 rounded p-1.5 text-xs text-white font-mono"
                                                        />
                                                    </div>
                                                </div>
                                            )}

                                            {gw.type === 'api' && (
                                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                                    <div className="space-y-1">
                                                        <label className="text-[10px] text-slate-400">Merchant ID</label>
                                                        <input
                                                            type="text"
                                                            value={gw.config?.merchant_id || ''}
                                                            onChange={e => {
                                                                const updated = [...paymentGateways];
                                                                updated[idx] = { ...gw, config: { ...gw.config, merchant_id: e.target.value } };
                                                                setPaymentGateways(updated);
                                                            }}
                                                            className="w-full bg-slate-900 border border-slate-700 rounded p-1.5 text-xs text-white font-mono"
                                                        />
                                                    </div>
                                                    <div className="space-y-1">
                                                        <label className="text-[10px] text-slate-400">API Base URL</label>
                                                        <input
                                                            type="text"
                                                            value={gw.config?.api_base_url || ''}
                                                            onChange={e => {
                                                                const updated = [...paymentGateways];
                                                                updated[idx] = { ...gw, config: { ...gw.config, api_base_url: e.target.value } };
                                                                setPaymentGateways(updated);
                                                            }}
                                                            className="w-full bg-slate-900 border border-slate-700 rounded p-1.5 text-xs text-white font-mono"
                                                        />
                                                    </div>
                                                    <div className="space-y-1">
                                                        <label className="text-[10px] text-slate-400">Webhook Secret</label>
                                                        <div className="w-full bg-slate-900/60 border border-amber-500/30 rounded p-1.5 text-[11px] text-amber-300">
                                                            Managed via server env var (<code className="font-mono">TLYNC_WEBHOOK_SECRET</code>) — never stored in public config.
                                                        </div>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                </div>
            </div>
        </div>
    )
}
