"use client";

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useActiveBusiness } from '@/context/providers/ActiveBusinessProvider';
import { SkeletonStats, SkeletonCardGrid } from '@/components/ui/SkeletonLoaders';
import { Badge } from '@/components/ui/badge';
import { Search, ThumbsUp, ThumbsDown, Activity, Ticket, ArrowUpRight, ArrowDownRight, QrCode, MessageSquare, Flag, Play, Pause, AlertCircle, Clock, ShieldAlert, ShieldCheck, Store, AlertTriangle, Crown, Check, UploadCloud, File as FileIcon, Loader2, Printer } from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip as RechartsTooltip } from 'recharts';
import ScannerModal from '@/components/merchant/ScannerModal';
import PrintableQrKitModal from '@/components/merchant/PrintableQrKitModal';
import Link from 'next/link';
import { useTagdeer } from '@/context/TagdeerContext';
import { PlatformHelp } from '@/components/profile/PlatformHelp';
import { getPresignedUploadUrl } from '@/app/actions/storage';
import { claimErrorMessage, readClaimIntent, clearClaimIntent, readInviteIntent, OPEN_CLAIM_STATUSES } from '@/lib/businessClaims';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from "@/components/ui/dialog";
import FollowerCountNote from '@/components/merchant/FollowerCountNote';

// Define the 4 Possible Mock States
const MOCK_STATES = {
    ACTIVE: 'ACTIVE',
    NO_BUSINESS: 'NO_BUSINESS',
    NO_TIER: 'NO_TIER',
    SUSPENDED: 'SUSPENDED',
    PENDING_APPROVAL: 'PENDING_APPROVAL',
    RESTRICTED: 'RESTRICTED'
};

// Helper: convert ISO date to "2h ago" format
function getRelativeTime(isoDate) {
    if (!isoDate) return '';
    const diff = Date.now() - new Date(isoDate).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
}

// Helper: derive voting reason distribution from real log data
function deriveVotingReasons(logs) {
    const COLORS = ['#10b981', '#3b82f6', '#ef4444', '#eab308', '#8b5cf6', '#ec4899'];
    const reasonCounts = {};
    (logs || []).forEach(log => {
        const reason = log.reason_text || (log.type === 'recommend' ? 'Positive' : 'Concern');
        reasonCounts[reason] = (reasonCounts[reason] || 0) + 1;
    });
    const entries = Object.entries(reasonCounts);
    if (entries.length === 0) {
        return [{ name: 'No Data', value: 1, color: '#cbd5e1' }];
    }
    return entries.map(([name, value], i) => ({
        name,
        value,
        color: COLORS[i % COLORS.length]
    }));
}

export default function MerchantDashboard() {
    const { user, businesses, supabase, showToast, lang } = useTagdeer();
    const { activeBusiness: myBusiness, isLoadingBusinesses } = useActiveBusiness();
    const router = useRouter();
    const searchParams = useSearchParams();
    const offerToken = searchParams.get('offer');

    const [isScannerOpen, setIsScannerOpen] = useState(false);
    const [isQrKitOpen, setIsQrKitOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');

    // Real data state
    const [pendingDisputes, setPendingDisputes] = useState([]);
    const [activeCampaigns, setActiveCampaigns] = useState([]);
    const [campaignsLoaded, setCampaignsLoaded] = useState(false);
    const [couponsRedeemed, setCouponsRedeemed] = useState(0);
    const [pendingClaim, setPendingClaim] = useState(null);
    const [pendingClaimId, setPendingClaimId] = useState(null); // Keep track of the claim ID for updates
    const [pendingClaimBusinessId, setPendingClaimBusinessId] = useState(null);
    const [claimNote, setClaimNote] = useState('');
    const [claimProof, setClaimProof] = useState({ type: 'licence', code: '' });

    // File upload state for missing_docs re-upload
    const [selectedDoc, setSelectedDoc] = useState(null);
    const [isUploadingDoc, setIsUploadingDoc] = useState(false);

    // Feature State
    const [activeFeatures, setActiveFeatures] = useState([]);
    const [dashboardSubscription, setDashboardSubscription] = useState(null);

    // Someone who signed in from a business's claim page goes straight to the
    // claim form, unless they already have a claim open.
    useEffect(() => {
        if (!supabase || !user?.id || isLoadingBusinesses || myBusiness) return;
        // An admin's claim link wins: onboarding opens it in its own panel.
        const invite = readInviteIntent();
        if (invite) {
            router.replace(`/merchant/onboarding?invite=${invite}`);
            return;
        }
        const intended = readClaimIntent();
        if (!intended) return;
        let cancelled = false;
        supabase.from('business_claims').select('business_id, status').eq('user_id', user.id)
            .in('status', OPEN_CLAIM_STATUSES)
            .then(({ data }) => {
                if (cancelled) return;
                if ((data || []).length === 0) {
                    router.replace(`/merchant/onboarding?claim=${intended}`);
                } else if (data.some((c) => c.business_id === intended)) {
                    clearClaimIntent();
                }
            });
        return () => { cancelled = true; };
    }, [supabase, user?.id, isLoadingBusinesses, myBusiness, router]);

    // ==========================================
    // FETCH REAL DATA
    // ==========================================
    useEffect(() => {
        if (!supabase || !user) return;

        const fetchDashboardData = async () => {
            // Reset stale state from previous business selection
            setPendingClaim(null);
            setPendingClaimId(null);
            setPendingClaimBusinessId(null);
            setClaimNote('');
            setPendingDisputes([]);
            setActiveCampaigns([]);
            setCampaignsLoaded(false);
            setCouponsRedeemed(0);
            setActiveFeatures([]);

            try {
                // 1. Fetch claim status to check if admin approval is pending
                // If myBusiness exists, scope to that business; otherwise fetch the
                // user's most recent claim across all businesses so the pending-
                // approval UI still renders correctly for first-time merchants.
                let claimQuery = supabase
                    .from('business_claims')
                    .select('id, business_id, status, claim_status, decision_note, proof_type, claim_code')
                    .eq('user_id', user.id);

                if (myBusiness?.id) {
                    claimQuery = claimQuery.eq('business_id', myBusiness.id);
                }

                const { data: claimData, error: claimQueryError } = await claimQuery
                    .order('created_at', { ascending: false })
                    .limit(1)
                    .maybeSingle();

                if (claimQueryError && claimQueryError.code !== 'PGRST116') {
                    console.error("Error fetching claim status:", claimQueryError);
                }

                if (claimData) {
                    const status = claimData.status || claimData.claim_status || 'pending';
                    if (status === 'pending' || status === 'missing_docs') {
                        setPendingClaim(status);
                        setPendingClaimId(claimData.id); // store ID to update later
                        setPendingClaimBusinessId(claimData.business_id);
                        setClaimNote(status === 'missing_docs' ? (claimData.decision_note || '') : '');
                        setClaimProof({ type: claimData.proof_type || 'licence', code: claimData.claim_code || '' });
                    }
                }

                // Fetch subscription status for lifecycle-aware UI
                const { data: subData } = await supabase
                    .from('subscriptions')
                    .select('status, tier, expires_at')
                    .eq('profile_id', user.id)
                    .order('created_at', { ascending: false })
                    .limit(1)
                    .maybeSingle();

                if (subData) {
                    // If subscription is Suspended, override the mock state
                    if (subData.status === 'Suspended') {
                        // The existing SUSPENDED render block handles this
                        // We just need to set business status to trigger it
                    }
                    // Store subscription for the welcome bar
                    setDashboardSubscription(subData);
                }

                if (!myBusiness) return; // Only fetch campaigns/disputes if business is approved/linked

                // Fetch pending disputes
                const { data: disputes } = await supabase
                    .from('disputes')
                    .select('id, reason, status, created_at')
                    .eq('business_id', myBusiness.id)
                    .in('status', ['pending_admin_review', 'in_review'])
                    .order('created_at', { ascending: false })
                    .limit(5);

                if (disputes) {
                    setPendingDisputes(disputes.map(d => ({
                        id: `DSP-${d.id.substring(0, 3).toUpperCase()}`,
                        reason: d.reason || 'Dispute',
                        status: d.status === 'pending_admin_review' ? 'Pending Admin' : 'In Review',
                        time: getRelativeTime(d.created_at)
                    })));
                }

                // Fetch active features for this specific branch
                try {
                    const { data: allocations } = await supabase
                        .from('feature_allocations')
                        .select('feature_type')
                        .eq('business_id', myBusiness.id)
                        .eq('status', 'active');

                    if (allocations) {
                        setActiveFeatures(allocations.map(a => a.feature_type));
                    }
                } catch (_) { /* table may not exist yet */ }

                // Fetch active campaigns from merchant_coupons (platform_coupon_pools was dropped)
                const { data: campaigns } = await supabase
                    .from('merchant_coupons')
                    .select('id, title, initial_quantity, claimed_count, status')
                    .eq('business_id', myBusiness.id)
                    .order('created_at', { ascending: false })
                    .limit(5);

                // Used coupons come from the append-only redemption log (P1), one row per
                // coupon used at the counter. claimed_count only counts coupons handed out.
                const campaignIds = (campaigns || []).map(c => c.id);
                const usedByProgram = {};
                if (campaignIds.length > 0) {
                    const { data: events } = await supabase
                        .from('redemption_events')
                        .select('program_id')
                        .in('program_id', campaignIds);
                    (events || []).forEach(e => { usedByProgram[e.program_id] = (usedByProgram[e.program_id] || 0) + 1; });
                }

                if (campaigns) {
                    setActiveCampaigns(campaigns.map(c => ({
                        name: c.title || 'Campaign',
                        given: c.claimed_count || 0,
                        total: c.initial_quantity || 0,
                        used: usedByProgram[c.id] || 0,
                        status: c.status === 'active' ? 'Active' : (c.claimed_count >= (c.initial_quantity || 0) ? 'Exhausted' : 'Paused')
                    })));
                    setCampaignsLoaded(true);
                }

                // All coupons used at this business, every program, not only the last five.
                const { count: usedCount } = await supabase
                    .from('redemption_events')
                    .select('id', { count: 'exact', head: true })
                    .eq('business_id', myBusiness.id);
                setCouponsRedeemed(usedCount || 0);
            } catch (err) {
                console.error('Dashboard data fetch error:', err);
            }
        };

        fetchDashboardData();
    }, [supabase, myBusiness?.id, user?.id]);

    // ==========================================
    // LOADING GUARD (must be AFTER all hooks)
    // ==========================================
    if (user === undefined || isLoadingBusinesses) {
        return (
            <div className="space-y-6 p-8">
                <SkeletonStats count={5} variant="light" />
                <SkeletonCardGrid count={3} />
            </div>
        );
    }

    // ==========================================
    // DYNAMIC STATES
    // ==========================================
    let currentMockState = MOCK_STATES.ACTIVE;

    // Prioritize pending claim over "no business", because if they just submitted a claim, 
    // myBusiness won't exist yet since it's not approved and linked to their owner_id
    if (pendingClaim === 'pending' || pendingClaim === 'missing_docs') {
        currentMockState = MOCK_STATES.PENDING_APPROVAL;
    } else if (!myBusiness) {
        currentMockState = MOCK_STATES.NO_BUSINESS;
    } else if (myBusiness.status === 'restricted') {
        currentMockState = MOCK_STATES.RESTRICTED;
    } else if (myBusiness.status === 'pending_review') {
        currentMockState = MOCK_STATES.PENDING_APPROVAL;
    } else if (dashboardSubscription?.status === 'Suspended') {
        currentMockState = MOCK_STATES.SUSPENDED;
    } else if (dashboardSubscription?.status === 'Terminated') {
        currentMockState = MOCK_STATES.SUSPENDED; // Re-use suspended UI with different copy
    }

    // Derived Metrics
    let metrics = {
        totalInteractions: 0,
        recommendations: 0,
        complaints: 0,
        couponsRedeemed: couponsRedeemed
    };

    let recentExperiences = [];
    let topCategories = [];

    if (myBusiness) {
        metrics.recommendations = myBusiness.recommends || 0;
        metrics.complaints = myBusiness.complains || 0;
        metrics.totalInteractions = metrics.recommendations + metrics.complaints;

        // Map live logs to dashboard format
        recentExperiences = [...(myBusiness.logs || [])].map((log) => ({
            id: `LOG-${String(log.id).substring(0, 6).toUpperCase()}`,
            user: log.is_verified ? 'VIP User' : 'Anonymous',
            type: log.type === 'recommend' ? 'Recommend' : 'Complain',
            date: log.date,
            reason: log.text || 'N/A',
            hasReceipt: false,
            rawText: log.text
        }));

        // Dynamically compute Top Categories from positive logs
        const positiveLogs = myBusiness.logs.filter(l => l.type === 'recommend');
        topCategories = [
            { category: 'General Service', score: `${positiveLogs.length > 0 ? '95%' : 'N/A'}`, positive: true },
        ];
    }

    // Filter experiences by search query
    const filteredExperiences = searchQuery
        ? recentExperiences.filter(exp =>
            exp.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
            exp.user.toLowerCase().includes(searchQuery.toLowerCase()) ||
            exp.reason.toLowerCase().includes(searchQuery.toLowerCase())
        )
        : recentExperiences;

    // Derived Metric: Interaction Rate (based on total interactions)
    const interactionRate = metrics.totalInteractions > 0 ? ((metrics.recommendations / metrics.totalInteractions) * 100).toFixed(1) : 0;

    // Derive voting reasons from actual log data
    const votingReasons = deriveVotingReasons(myBusiness?.logs || []);

    const handleReuploadDocument = async (e) => {
        e.preventDefault();
        if (!selectedDoc) {
            showToast("Please select a document.", "error");
            return;
        }

        setIsUploadingDoc(true);
        try {
            // 1. Get secure upload URL
            const uploadInit = await getPresignedUploadUrl({
                folder: 'merchant_documents',
                filename: selectedDoc.name,
                contentType: selectedDoc.type || 'application/octet-stream'
            });

            if (!uploadInit?.success || !uploadInit.uploadUrl) {
                throw new Error("Failed to initialize secure upload");
            }

            // 2. Upload file to R2
            const response = await fetch(uploadInit.uploadUrl, {
                method: 'PUT',
                body: selectedDoc,
                headers: {
                    'Content-Type': selectedDoc.type || 'application/octet-stream'
                }
            });

            if (!response.ok) {
                throw new Error("Failed to upload document to R2 storage");
            }

            // 3. Send the new document; the claim goes back under review.
            if (!pendingClaimBusinessId) {
                throw new Error("We could not find your claim. Please reload the page.");
            }
            const { error: updateError } = await supabase.rpc('submit_business_claim', {
                p_business_id: pendingClaimBusinessId,
                p_document_url: uploadInit.objectKey,
                p_file_size: selectedDoc.size,
                p_mime_type: selectedDoc.type || 'application/octet-stream',
                p_proof_type: claimProof.type
            });

            if (updateError) {
                throw new Error(claimErrorMessage(updateError, 'en'));
            }

            // Success! Update local state
            setPendingClaim('pending');
            setClaimNote('');
            setSelectedDoc(null);
            showToast("Document submitted successfully. Claim is back under review.");
        } catch (error) {
            console.error("Re-upload error:", error);
            showToast(error.message || "Failed to submit document. Please try again.", "error");
        } finally {
            setIsUploadingDoc(false);
        }
    };

    // ==========================================
    // RENDER: PENDING APPROVAL STATE
    // ==========================================
    if (currentMockState === MOCK_STATES.PENDING_APPROVAL) {
        return (
            <div className="h-[80vh] flex flex-col items-center justify-center p-8 text-center animate-in zoom-in duration-500">
                <div className={`w-24 h-24 rounded-full flex items-center justify-center mb-6 ${pendingClaim === 'missing_docs' ? 'bg-red-100 dark:bg-red-900/30 text-red-600' : 'bg-amber-100 dark:bg-amber-900/30 text-amber-600'}`}>
                    {pendingClaim === 'missing_docs' ? <AlertCircle className="w-12 h-12" /> : <Clock className="w-12 h-12" />}
                </div>
                <h2 className="text-3xl font-black mb-4">{pendingClaim === 'missing_docs' ? 'Action Required' : 'Profile Under Review'}</h2>
                <p className="text-slate-500 max-w-lg mx-auto text-lg mb-8">
                    {pendingClaim === 'missing_docs'
                        ? 'We need another document before we can confirm you as the owner. Please upload it below.'
                        : 'Your business profile is currently being reviewed by our admin team. You will regain access to the platform once your profile meets our directory standards and is approved.'}
                </p>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl w-full max-w-md shadow-sm text-left mb-6">
                    <h3 className="font-bold mb-4 flex items-center gap-2"><Activity className="w-5 h-5 text-indigo-500" /> Account Status</h3>
                    <div className="space-y-4">
                        <div className="flex justify-between items-center text-sm">
                            <span className="text-slate-500">Verification Documents</span>
                            <Badge variant="outline" className={`border-0 ${pendingClaim === 'missing_docs' ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}>
                                {pendingClaim === 'missing_docs' ? 'Missing/Invalid' : 'In Review'}
                            </Badge>
                        </div>
                        <div className="flex justify-between items-center text-sm">
                            <span className="text-slate-500">Subscription Setup</span>
                            <Badge variant="outline" className="bg-amber-50 text-amber-700 border-0">Awaiting Invoice</Badge>
                        </div>
                    </div>
                </div>

                {pendingClaim === 'missing_docs' && claimNote && (
                    <div className="bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/50 p-4 rounded-2xl w-full max-w-md shadow-sm text-left mb-6">
                        <p className="text-xs font-bold uppercase tracking-wide text-red-600 mb-1">Note from the Tagdeer team</p>
                        <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-line">{claimNote}</p>
                    </div>
                )}

                {/* Upload Form for Missing Docs */}
                {pendingClaim === 'missing_docs' && (
                    <form onSubmit={handleReuploadDocument} className="bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/50 p-6 rounded-2xl w-full max-w-md shadow-sm text-left animate-in slide-in-from-bottom-4">
                        <h3 className="font-bold mb-3 flex items-center gap-2 text-red-800 dark:text-red-400">
                            <UploadCloud className="w-5 h-5" /> Submit New Document
                        </h3>
                        <p className="text-sm text-red-600/80 dark:text-red-400/80 mb-4">
                            {claimProof.type === 'shop_front'
                                ? 'Please upload a new photo of the shop front, with your code written clearly on a paper. Supported formats: JPG, PNG. Max size: 10MB.'
                                : 'Please upload a clear, legible copy of your commercial license. Supported formats: JPG, PNG, PDF. Max size: 10MB.'}
                        </p>
                        {claimProof.type === 'shop_front' && claimProof.code && (
                            <p className="mb-4 text-center">
                                <span className="text-xs text-red-700/80 block">Your code</span>
                                <span dir="ltr" className="font-mono text-2xl font-black tracking-[0.3em] text-slate-900 dark:text-white">{claimProof.code}</span>
                            </p>
                        )}

                        <div className="mb-4">
                            <div className="flex items-center justify-center w-full">
                                <label htmlFor="reupload-file" className={`flex flex-col items-center justify-center w-full h-32 border-2 border-dashed rounded-lg cursor-pointer transition-colors ${selectedDoc ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-900/20' : 'border-red-300 dark:border-red-700 bg-white dark:bg-slate-800 hover:bg-red-50/50 dark:hover:bg-red-900/10'}`}>
                                    <div className="flex flex-col items-center justify-center pt-5 pb-6 text-center px-4">
                                        {selectedDoc ? (
                                            <>
                                                <div className="w-10 h-10 rounded-full bg-indigo-100 dark:bg-indigo-900/50 flex items-center justify-center text-indigo-600 mb-2">
                                                    <FileIcon className="w-5 h-5" />
                                                </div>
                                                <p className="text-sm font-semibold text-indigo-700 dark:text-indigo-400 line-clamp-1">{selectedDoc.name}</p>
                                                <p className="text-xs text-indigo-500/80 mt-1">{(selectedDoc.size / (1024 * 1024)).toFixed(2)} MB</p>
                                            </>
                                        ) : (
                                            <>
                                                <UploadCloud className="w-8 h-8 mb-2 text-red-400" />
                                                <p className="mb-1 text-sm text-slate-500 dark:text-slate-400"><span className="font-semibold text-indigo-600 dark:text-indigo-400">Click to upload</span> or drag and drop</p>
                                            </>
                                        )}
                                    </div>
                                    <input
                                        id="reupload-file"
                                        type="file"
                                        className="hidden"
                                        accept="image/jpeg,image/png,image/webp,application/pdf"
                                        onChange={(e) => {
                                            if (e.target.files && e.target.files[0]) {
                                                if (e.target.files[0].size > 10 * 1024 * 1024) {
                                                    showToast("File is too large. Maximum size is 10MB.", "error");
                                                    return;
                                                }
                                                setSelectedDoc(e.target.files[0]);
                                            }
                                        }}
                                    />
                                </label>
                            </div>
                        </div>

                        <Button
                            type="submit"
                            disabled={!selectedDoc || isUploadingDoc}
                            className="w-full bg-red-600 hover:bg-red-700 text-white shadow-sm h-11"
                        >
                            {isUploadingDoc ? (
                                <>
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                    Uploading & Submitting...
                                </>
                            ) : (
                                'Submit Document for Review'
                            )}
                        </Button>
                    </form>
                )}
            </div>
        );
    }

    // ==========================================
    // RENDER: SUSPENDED STATE
    // ==========================================
    if (currentMockState === MOCK_STATES.SUSPENDED) {
        return (
            <div className="min-h-[80vh] flex flex-col items-center justify-center p-4">
                <div className="bg-red-50 dark:bg-red-950/30 border-2 border-red-200 dark:border-red-900 rounded-3xl p-8 md:p-12 text-center max-w-2xl w-full shadow-2xl shadow-red-500/10 animate-in slide-in-from-bottom-4">
                    <div className="w-20 h-20 bg-red-100 dark:bg-red-900 text-red-600 rounded-full flex items-center justify-center mx-auto mb-6">
                        <ShieldAlert className="w-10 h-10" />
                    </div>
                    <h2 className="text-3xl md:text-4xl font-black text-red-700 dark:text-red-500 mb-4">Account Suspended</h2>
                    <p className="text-lg text-red-600/80 dark:text-red-400 mb-8 leading-relaxed">
                        Your merchant account has been temporarily suspended due to a violation of our terms of service or a delay in subscription payment. You are currently locked out of your dashboard.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-4 justify-center">
                        <Button className="bg-red-600 hover:bg-red-700 text-white rounded-xl h-12 px-8 text-base">
                            Pay Outstanding Balance
                        </Button>
                        <Button variant="outline" className="border-red-200 text-red-700 hover:bg-red-50 rounded-xl h-12 px-8 text-base">
                            Contact Support
                        </Button>
                    </div>
                </div>
            </div>
        );
    }

    // ==========================================
    // RENDER: RESTRICTED STATE (REQUIRES FIXES)
    // ==========================================
    if (currentMockState === MOCK_STATES.RESTRICTED) {
        return (
            <div className="min-h-[80vh] flex flex-col items-center justify-center p-4">
                <div className="bg-red-50 dark:bg-red-950/30 border-2 border-red-200 dark:border-red-900 rounded-3xl p-8 md:p-12 text-center max-w-2xl w-full shadow-2xl shadow-red-500/10 animate-in slide-in-from-bottom-4 relative overflow-hidden">
                    <div className="w-20 h-20 bg-red-100 dark:bg-red-900 text-red-600 rounded-full flex items-center justify-center mx-auto mb-6">
                        <Flag className="w-10 h-10" />
                    </div>
                    <h2 className="text-3xl md:text-4xl font-black text-red-700 dark:text-red-500 mb-4">Profile Restricted</h2>
                    <p className="text-lg text-red-600/80 dark:text-red-400 mb-6 leading-relaxed">
                        Your business profile has been temporarily hidden from the public directory. Our moderation team has left the following note regarding necessary changes:
                    </p>

                    <div className="bg-white dark:bg-slate-900 border border-red-200 dark:border-red-800 rounded-xl p-5 mb-8 text-left relative">
                        <div className="absolute top-0 left-0 w-1 h-full bg-red-500 rounded-l-xl"></div>
                        <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200 mb-2 flex items-center gap-2">
                            <AlertCircle className="w-4 h-4 text-red-500" /> Admin Note
                        </h4>
                        <p className="text-slate-600 dark:text-slate-400 whitespace-pre-wrap">
                            {myBusiness?.restriction_reason || "Please ensure your business details comply with our directory guidelines."}
                        </p>
                    </div>

                    <p className="text-sm text-slate-500 mb-6 font-medium">
                        Please update your profile details in the Settings page to comply with this notice, then resubmit your profile for review.
                    </p>

                    <div className="flex flex-col sm:flex-row gap-4 justify-center">
                        <Button
                            className="bg-red-600 hover:bg-red-700 text-white rounded-xl h-12 px-8 text-base shadow-sm"
                            onClick={async () => {
                                try {
                                    const { error } = await supabase
                                        .from('businesses')
                                        .update({ status: 'pending_review' })
                                        .eq('id', myBusiness.id);
                                    if (error) throw error;
                                    showToast("Profile resubmitted for review successfully.");
                                } catch (err) {
                                    console.error("Resubmit error:", err);
                                    showToast("Failed to resubmit profile.", "error");
                                }
                            }}
                        >
                            Resubmit Profile for Review
                        </Button>
                        <Button
                            variant="outline"
                            className="border-red-200 text-red-700 hover:bg-red-50 rounded-xl h-12 px-8 text-base bg-white dark:bg-transparent dark:hover:bg-red-900/20"
                            onClick={() => router.push('/merchant/settings')}
                        >
                            Edit Profile Details
                        </Button>
                    </div>
                </div>
            </div>
        );
    }

    // ==========================================
    // RENDER: NO BUSINESS CLAIMED STATE
    // ==========================================
    if (currentMockState === MOCK_STATES.NO_BUSINESS) {
        return (
            <div className="min-h-[80vh] flex flex-col items-center justify-center p-4 text-center">
                <div className="w-24 h-24 bg-emerald-50 dark:bg-emerald-900/40 text-emerald-700 rounded-full flex items-center justify-center mb-8 border-4 border-white dark:border-slate-950 shadow-xl">
                    <Store className="w-10 h-10" />
                </div>
                <h2 className="text-4xl font-black text-slate-900 dark:text-white mb-4" dir="auto">
                    {lang === 'en' ? 'Welcome to Tagdeer!' : 'أهلاً بك في تقدير!'}
                </h2>
                <p className="text-xl text-slate-500 dark:text-slate-400 max-w-lg mx-auto mb-10" dir="auto">
                    {lang === 'en'
                        ? "You don't have a business on the platform yet. Claim or register your business to unlock the full merchant dashboard."
                        : 'لا يوجد لديك نشاط على المنصة بعد. استلم نشاطك أو سجّله لتفتح لوحة التاجر كاملة.'}
                </p>
                <Link href={offerToken ? `/merchant/onboarding?offer=${encodeURIComponent(offerToken)}` : '/merchant/onboarding'}>
                    <Button size="lg" className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-full h-14 px-10 text-lg shadow-lg shadow-emerald-600/20 font-bold">
                        {lang === 'en' ? 'Start Your Business Claim Process' : 'ابدأ استلام نشاطك'}
                        <ArrowUpRight className={`w-5 h-5 ${lang === 'en' ? 'ml-2' : 'mr-2 -scale-x-100'}`} />
                    </Button>
                </Link>
            </div>
        );
    }

    // ==========================================
    // NORMAL ACTIVE DASHBOARD RENDER
    // (NO_TIER state renders this but forces a modal over it)
    // ==========================================
    return (
        <div className="space-y-8 animate-in fade-in duration-300 relative">

            {/* Placeholder for future tier upsell */}

            {/* Subscription Lifecycle Banner */}
            {dashboardSubscription && ['Expiring Soon', 'Grace Period', 'Pending'].includes(dashboardSubscription.status) && (
                <div className={`p-4 rounded-2xl border flex items-center justify-between ${
                    dashboardSubscription.status === 'Expiring Soon'
                        ? 'bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800'
                        : dashboardSubscription.status === 'Grace Period'
                        ? 'bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-800'
                        : 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800'
                }`}>
                    <div className="flex items-center gap-3">
                        <AlertTriangle className={`w-5 h-5 ${
                            dashboardSubscription.status === 'Expiring Soon' ? 'text-amber-500' :
                            dashboardSubscription.status === 'Grace Period' ? 'text-red-500' : 'text-emerald-600'
                        }`} />
                        <div>
                            <p className="font-bold text-sm">
                                {dashboardSubscription.status === 'Expiring Soon'
                                    ? `Subscription expires on ${new Date(dashboardSubscription.expires_at).toLocaleDateString()}`
                                    : dashboardSubscription.status === 'Grace Period'
                                    ? 'Your subscription has expired! Renew now to keep your features.'
                                    : 'Payment submitted — awaiting admin confirmation.'
                                }
                            </p>
                        </div>
                    </div>
                    {dashboardSubscription.status !== 'Pending' && (
                        <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-full" onClick={() => router.push('/merchant/settings')}>
                            Renew Now
                        </Button>
                    )}
                </div>
            )}

            {/* 1. Welcome & Search Bar */}
            <div className="flex flex-col md:flex-row justify-between items-center gap-6 bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
                <div className="w-full md:w-1/3">
                    <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
                        Good Morning, <span className="text-emerald-700 truncate max-w-[200px]">{myBusiness ? myBusiness.name : 'Merchant'}</span>
                    </h1>
                    <div className="flex items-center gap-2 mt-2">
                        {activeFeatures.includes('shield') && (
                            <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100 border-0 shadow-sm"><ShieldCheck className="w-3 h-3 mr-1" /> Shield Active</Badge>
                        )}
                        <p className="text-slate-500 text-sm">Here's what's happening today.</p>
                    </div>
                </div>

                <div className="w-full md:w-1/3 relative">
                    <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 text-slate-400 w-4 h-4" />
                    <Input
                        placeholder="Search VIP logs, coupons, disputes..."
                        className="pl-10 bg-slate-50/50 border-slate-200 rounded-full h-11 shadow-inner focus-visible:ring-indigo-500 w-full"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                    />
                </div>

                <div className="w-full md:w-1/3 flex flex-wrap justify-end gap-2">
                    <Button
                        variant="outline"
                        onClick={() => setIsQrKitOpen(true)}
                        disabled={!myBusiness}
                        className="w-full sm:w-auto border-emerald-200 text-emerald-700 hover:bg-emerald-50 rounded-full h-11 px-4"
                    >
                        <Printer className="w-4 h-4 me-2" />
                        {lang === 'ar' ? 'كود QR والمشاركة' : 'QR Kit & Sharing'}
                    </Button>
                    <Button
                        onClick={() => setIsScannerOpen(true)}
                        className="w-full sm:w-auto bg-indigo-600 hover:bg-indigo-700 shadow-md shadow-indigo-500/20 rounded-full h-11 px-6"
                    >
                        <QrCode className="w-5 h-5 mr-2" />
                        Scan Customer VIP
                    </Button>
                </div>
            </div>

            {/* 1b. Post-Claim Starter Loyalty Campaign Growth Banner (shown after load when merchant has 0 active campaigns) */}
            {campaignsLoaded && myBusiness && !activeCampaigns.some((c) => c.status === 'Active') && (
                <div className="rounded-2xl bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 text-white p-5 sm:p-6 shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                        <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                            <Ticket className="w-6 h-6 text-amber-300" aria-hidden="true" />
                        </div>
                        <div className="space-y-1">
                            <p className="font-black text-base sm:text-lg">
                                {lang === 'ar'
                                    ? '🎁 حملتك المجانية جاهزة: أضف حتى 25 كوبون ولاء لجذب زوار جدد!'
                                    : '🎁 Ready to Attract New Visitors? Launch Your Free 25-Coupon Starter Campaign!'}
                            </p>
                            <p className="text-xs sm:text-sm text-emerald-50/90 leading-relaxed max-w-2xl">
                                {lang === 'ar'
                                    ? 'يوزّع تقدير كوبونك تلقائياً عبر صندوق اكتشاف المجتمع على أعضاء موثّقين لم يزوروا نشاطك من قبل — زيادة حقيقية في الزيارات والمبيعات بدون إعلانات مدفوعة وبمؤشر قَدْر محايد 100%.'
                                    : 'Tagdeer drops your loyalty coupon neutrally into verified members’ wallets — prioritizing people who have never visited you before to drive fresh foot traffic and sales with zero ad spend.'}
                            </p>
                        </div>
                    </div>
                    <Link href="/merchant/coupons" className="shrink-0">
                        <Button className="bg-white text-emerald-800 hover:bg-emerald-50 font-extrabold rounded-xl px-5 h-11 shadow-sm w-full md:w-auto">
                            {lang === 'ar' ? 'أضف كوبونات الولاء الآن ←' : 'Launch Loyalty Coupons →'}
                        </Button>
                    </Link>
                </div>
            )}

            {/* F1: followers (count only) */}
            {myBusiness?.id && <FollowerCountNote businessId={myBusiness.id} lang={lang} />}

            {/* 2. Pulse Cards (5 Column Grid) */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">

                {/* Metric 1 */}
                <Card className="border-slate-200 shadow-sm col-span-1 rounded-2xl overflow-hidden relative group">
                    <div className="absolute top-0 right-0 p-3">
                    </div>
                    <CardContent className="p-5 pt-8">
                        <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mb-4">
                            <ThumbsUp className="w-5 h-5" />
                        </div>
                        <div className="text-3xl font-bold text-slate-800 mb-1">{metrics.recommendations}</div>
                        <div className="text-xs text-slate-500 font-medium">Recommendations</div>
                    </CardContent>
                </Card>

                {/* Metric 2 */}
                <Card className="border-slate-200 shadow-sm col-span-1 rounded-2xl overflow-hidden relative group">
                    <div className="absolute top-0 right-0 p-3">
                    </div>
                    <CardContent className="p-5 pt-8">
                        <div className="w-10 h-10 rounded-full bg-red-50 text-red-500 flex items-center justify-center mb-4">
                            <ThumbsDown className="w-5 h-5" />
                        </div>
                        <div className="text-3xl font-bold text-slate-800 mb-1">{metrics.complaints}</div>
                        <div className="text-xs text-slate-500 font-medium">Complaints</div>
                    </CardContent>
                </Card>

                {/* Metric 3 */}
                <Card className="border-slate-200 shadow-sm col-span-1 rounded-2xl overflow-hidden relative group">
                    <div className="absolute top-0 right-0 p-3">
                    </div>
                    <CardContent className="p-5 pt-8">
                        <div className="w-10 h-10 rounded-full bg-indigo-50 text-indigo-500 flex items-center justify-center mb-4">
                            <Activity className="w-5 h-5" />
                        </div>
                        <div className="text-3xl font-bold text-slate-800 mb-1">{interactionRate}%</div>
                        <div className="text-xs text-slate-500 font-medium">Recommend Rate</div>
                    </CardContent>
                </Card>

                {/* Metric 4 */}
                <Card className="border-slate-200 shadow-sm col-span-1 rounded-2xl overflow-hidden relative group">
                    <CardContent className="p-5 pt-8">
                        <div className="w-10 h-10 rounded-full bg-amber-50 text-amber-500 flex items-center justify-center mb-4">
                            <Ticket className="w-5 h-5" />
                        </div>
                        <div className="text-3xl font-bold text-slate-800 mb-1">{metrics.couponsRedeemed}</div>
                        <div className="text-xs text-slate-500 font-medium">{lang === 'ar' ? 'كوبونات استُخدمت عندك' : 'Coupons used at your place'}</div>
                    </CardContent>
                </Card>

                {/* Donut Chart */}
                <Card className="border-slate-200 shadow-sm col-span-1 md:col-span-2 lg:col-span-1 rounded-2xl overflow-hidden flex flex-col justify-center relative">
                    <CardContent className="p-5 flex items-center h-full">
                        <div className="w-1/2">
                            <div className="text-xs text-slate-500 font-medium mb-1">Top Reason</div>
                            <div className="font-bold text-slate-800 flex items-center gap-1">
                                <span className="w-2 h-2 rounded-full bg-emerald-500"></span> Speed
                            </div>
                            <div className="font-bold text-slate-800 flex items-center gap-1 mt-1 text-sm">
                                <span className="w-2 h-2 rounded-full bg-emerald-500"></span> Quality
                            </div>
                        </div>
                        <div className="w-1/2 h-28 relative">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={votingReasons}
                                        cx="50%"
                                        cy="50%"
                                        innerRadius={35}
                                        outerRadius={45}
                                        paddingAngle={2}
                                        dataKey="value"
                                        stroke="none"
                                    >
                                        {votingReasons.map((entry, index) => (
                                            <Cell key={`cell-${index}`} fill={entry.color} />
                                        ))}
                                    </Pie>
                                    <RechartsTooltip contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)', fontSize: '12px', padding: '4px 8px' }} />
                                </PieChart>
                            </ResponsiveContainer>
                            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                <span className="text-lg font-bold text-slate-800">{metrics.totalInteractions}</span>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* 3. The Operational Core (Action Table) */}
            <Card className="border-slate-200 shadow-sm rounded-2xl overflow-hidden">
                <CardHeader className="bg-white border-b border-slate-100 pb-4">
                    <CardTitle className="text-lg text-slate-800">Recent VIP Experiences</CardTitle>
                </CardHeader>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left min-w-[500px]">
                        <thead className="text-xs text-slate-500 uppercase bg-slate-50 border-b border-slate-100">
                            <tr>
                                <th className="px-6 py-4 font-medium tracking-wider">Experience ID</th>
                                <th className="px-6 py-4 font-medium tracking-wider">User ID</th>
                                <th className="px-6 py-4 font-medium tracking-wider">Type</th>
                                <th className="px-6 py-4 font-medium tracking-wider">Date</th>
                                <th className="px-6 py-4 font-medium tracking-wider">Reason</th>
                                <th className="px-6 py-4 font-medium tracking-wider text-right">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                            {filteredExperiences.map((exp) => (
                                <tr key={exp.id} className="hover:bg-slate-50/50 transition-colors group">
                                    <td className="px-6 py-4 font-medium text-slate-600">{exp.id}</td>
                                    <td className="px-6 py-4">
                                        <div className="flex items-center gap-2">
                                            <div className="w-6 h-6 rounded-full bg-slate-200 flex items-center justify-center text-[10px] font-bold text-slate-500">
                                                {exp.user.substring(0, 2)}
                                            </div>
                                            <span className="text-slate-700 font-medium">{exp.user}</span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <Badge variant="outline" className={`border-0 ${exp.type === 'Recommend' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
                                            {exp.type}
                                        </Badge>
                                    </td>
                                    <td className="px-6 py-4 text-slate-500">{exp.date}</td>
                                    <td className="px-6 py-4 text-slate-600">{exp.reason}</td>
                                    <td className="px-6 py-4 text-right">
                                        <div className="flex justify-end gap-2 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                                            {exp.type === 'Complain' ? (
                                                <>
                                                    {exp.hasReceipt && <Button size="sm" variant="outline" className="h-8 text-xs border-amber-200 text-amber-700 hover:bg-amber-50"><Flag className="w-3 h-3 mr-1" /> Flag</Button>}
                                                    <Button size="sm" variant="outline" className="h-8 text-xs border-indigo-200 text-indigo-700 hover:bg-indigo-50" onClick={() => router.push('/merchant/inbox')}><MessageSquare className="w-3 h-3 mr-1" /> Chat</Button>
                                                </>
                                            ) : (
                                                <Button size="sm" variant="ghost" className="h-8 text-xs text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700" onClick={() => showToast('Thank you noted! 🎉')}>Thank User</Button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </Card>

            {/* 4. Activity Widgets (3 Column Bottom Row) */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">

                {/* Widget 1: Pending Disputes */}
                <Card className="border-slate-200 shadow-sm rounded-2xl h-full flex flex-col">
                    <CardHeader className="pb-3">
                        <CardTitle className="text-sm font-bold flex items-center justify-between">
                            Pending Disputes
                            <span className="text-[10px] font-normal text-slate-400 border border-slate-200 px-2 py-0.5 rounded-full">Action Required</span>
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3 flex-1">
                        {pendingDisputes.length === 0 ? (
                            <div className="flex flex-col items-center justify-center h-full text-slate-400 py-8">
                                <AlertCircle className="w-8 h-8 mb-2 opacity-20" />
                                <span className="text-sm">No active disputes</span>
                            </div>
                        ) : pendingDisputes.map(dispute => (
                            <div key={dispute.id} className="flex items-center justify-between p-3 rounded-xl border border-slate-100 bg-slate-50/50 hover:border-slate-200 transition-colors">
                                <div className="flex items-center gap-3">
                                    <div className="w-8 h-8 rounded-full bg-amber-50 flex items-center justify-center">
                                        <Flag className="w-4 h-4 text-amber-500" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-semibold text-slate-800">{dispute.id}</p>
                                        <p className="text-xs text-slate-500">{dispute.time}</p>
                                    </div>
                                </div>
                                <Badge variant="secondary" className="bg-amber-100 text-amber-700 hover:bg-amber-100 border-0 text-[10px]">
                                    {dispute.status}
                                </Badge>
                            </div>
                        ))}
                    </CardContent>
                </Card>

                {/* Widget 2: Top Capabilities */}
                <Card className="border-slate-200 shadow-sm rounded-2xl h-full flex flex-col">
                    <CardHeader className="pb-3">
                        <CardTitle className="text-sm font-bold flex items-center justify-between">
                            Top Appreciated Categories
                            <span className="text-[10px] font-normal text-slate-400 border border-slate-200 px-2 py-0.5 rounded-full">Performance</span>
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3 flex-1">
                        {topCategories.map((cat, i) => (
                            <div key={i} className="flex items-center justify-between p-3 rounded-xl border border-slate-100 bg-slate-50/50 hover:border-slate-200 transition-colors">
                                <div className="flex items-center gap-3">
                                    <div className="w-8 h-8 rounded-full bg-emerald-50 flex items-center justify-center font-bold text-emerald-600 text-xs">
                                        {i + 1}
                                    </div>
                                    <div>
                                        <p className="text-sm font-semibold text-slate-800">{cat.category}</p>
                                    </div>
                                </div>
                                <div className="text-sm font-bold text-emerald-600 flex items-center gap-1">
                                    <ArrowUpRight className="w-3 h-3" /> {cat.score}
                                </div>
                            </div>
                        ))}
                    </CardContent>
                </Card>

                {/* Widget 3: Active Campaigns */}
                <Card className="border-slate-200 shadow-sm rounded-2xl h-full flex flex-col">
                    <CardHeader className="pb-3">
                        <CardTitle className="text-sm font-bold flex items-center justify-between">
                            Active Campaigns
                            <span className="text-[10px] font-normal text-slate-400 border border-slate-200 px-2 py-0.5 rounded-full">Marketing</span>
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3 flex-1">
                        {activeCampaigns.map((camp, i) => (
                            <div key={i} className="flex items-center justify-between p-3 rounded-xl border border-slate-100 bg-slate-50/50 hover:border-slate-200 transition-colors">
                                <div className="flex items-center gap-3">
                                    <div className={`w-8 h-8 rounded-full flex items-center justify-center ${camp.status === 'Active' ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-400'}`}>
                                        <Ticket className="w-4 h-4" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-semibold text-slate-800">{camp.name}</p>
                                        <p className="text-xs text-slate-500">
                                            {lang === 'ar'
                                                ? `وُزّع ${camp.given} من ${camp.total} · استُخدم ${camp.used}`
                                                : `Given ${camp.given} of ${camp.total} · Used ${camp.used}`}
                                        </p>
                                    </div>
                                </div>
                                <Button size="icon" variant="ghost" className={`h-8 w-8 rounded-full ${camp.status === 'Active' ? 'text-amber-500 hover:text-amber-600 hover:bg-amber-50' : 'text-slate-400'} `}>
                                    {camp.status === 'Active' ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                                </Button>
                            </div>
                        ))}
                    </CardContent>
                </Card>
            </div>

            {/* Platform Help & Feature Directory */}
            <PlatformHelp defaultTab="merchant" role="merchant" />

            <ScannerModal
                isOpen={isScannerOpen}
                onClose={() => setIsScannerOpen(false)}
                businessId={myBusiness?.id || ''}
            />

            <PrintableQrKitModal
                isOpen={isQrKitOpen}
                onClose={() => setIsQrKitOpen(false)}
                business={myBusiness}
                lang={lang}
            />

        </div>
    );
}
