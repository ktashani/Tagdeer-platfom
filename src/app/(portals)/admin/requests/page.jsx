'use client'

import { useState, useEffect } from 'react'
import { CheckCircle2, XCircle, FileImage, Search, ArrowLeft, Users } from 'lucide-react'
import { useTagdeer } from '@/context/TagdeerContext'
import { SkeletonList } from '@/components/ui/SkeletonLoaders'
import { mapAdminClaims, CLOSED_CLAIM_STATUSES, proofLabel } from '@/lib/businessClaims'
import ClaimVerdict from '@/components/admin/ClaimVerdict'

export default function RequestsPage() {
    const { businesses, supabase, showToast } = useTagdeer()
    const [requests, setRequests] = useState([])
    const [selectedRequest, setSelectedRequest] = useState(null)
    const [searchQuery, setSearchQuery] = useState('')
    const [mobileStatusTab, setMobileStatusTab] = useState('pending')
    const [isLoading, setIsLoading] = useState(true)

    const [reloadKey, setReloadKey] = useState(0)

    useEffect(() => {
        if (!supabase) {
            setIsLoading(false)
            return
        }

        const loadClaims = async () => {
            try {
                // Use the admin API route which bypasses RLS with the service role key
                // (The admin portal uses cookie-based auth, so auth.uid() is NULL and RLS blocks direct Supabase queries)
                const resp = await fetch('/api/admin/claims');
                if (!resp.ok) {
                    console.error('Error fetching claims:', resp.status);
                    setIsLoading(false);
                    return;
                }

                const { claims, profiles: profilesList } = await resp.json();
                setRequests(mapAdminClaims(claims || [], profilesList || [], businesses || []))
            } catch (err) {
                console.error('Error loading claims:', err);
            }
            setIsLoading(false)
        }
        loadClaims()
    }, [supabase, businesses, reloadKey])

    const filteredRequests = requests.filter(r =>
        r.businessName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.requester.toLowerCase().includes(searchQuery.toLowerCase())
    )

    const pending = filteredRequests.filter(r => r.status === 'pending')
    const missingDocs = filteredRequests.filter(r => r.status === 'missing_docs')
    const approved = filteredRequests.filter(r => r.status === 'approved')
    const closed = filteredRequests.filter(r => CLOSED_CLAIM_STATUSES.includes(r.status))

    const [isSaving, setIsSaving] = useState(false)

    const updateStatus = async (id, newStatus, note = '') => {
        if (newStatus !== 'approved' && !note.trim()) {
            showToast('Write a short note for the business owner first.', 'error')
            return false
        }
        setIsSaving(true)
        try {
            const res = await fetch('/api/admin/claims/update', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Requested-With': 'TagdeerAdmin'
                },
                body: JSON.stringify({ claimId: id, status: newStatus, note: note.trim() })
            });

            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                console.error('Update failed:', data.error);
                showToast(data.error || 'Could not save the decision.', 'error');
                return false
            }

            setSelectedRequest(null)
            const closedOthers = data?.result?.other_claims_closed || 0
            const label = newStatus === 'approved' ? 'approved' : newStatus === 'rejected' ? 'rejected' : 'sent back for a document'
            showToast(closedOthers > 0
                ? `Claim ${label}. ${closedOthers} other claim(s) on this business were closed.`
                : `Claim ${label}.`)
            // Approval closes other claims on the same business, so reload the queue.
            setReloadKey(k => k + 1)
            return true
        } catch (err) {
            console.error(err);
            showToast('An unexpected error occurred.', 'error');
            return false
        } finally {
            setIsSaving(false)
        }
    }

    if (isLoading) {
        return (
            <div className="animate-in fade-in duration-500 p-6">
                <div className="mb-8"><div className="h-8 w-48 bg-slate-800 rounded animate-pulse" /><div className="h-4 w-64 bg-slate-800/50 rounded animate-pulse mt-2" /></div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <SkeletonList count={3} variant="dark" />
                    <SkeletonList count={2} variant="dark" />
                    <SkeletonList count={2} variant="dark" />
                </div>
            </div>
        )
    }

    const mobileActiveList =
        mobileStatusTab === 'missing_docs'
            ? missingDocs
            : mobileStatusTab === 'approved'
                ? approved
                : mobileStatusTab === 'closed'
                    ? closed
                    : pending

    return (
        <div className="animate-in fade-in duration-500 min-h-[calc(100vh-8rem)] md:h-[calc(100vh-8rem)] flex flex-col">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5 md:mb-8 shrink-0">
                <div>
                    <h1 className="text-2xl md:text-3xl font-bold text-white tracking-tight">Business Requests</h1>
                    <p className="text-slate-400 text-sm md:text-base mt-1">Verify and onboard new merchants to the Tagdeer platform.</p>
                </div>
                <div className="flex items-center gap-3 w-full md:w-auto">
                    <div className="relative w-full md:w-64">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                        <input
                            type="text"
                            placeholder="Search requests..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="bg-slate-900 border border-slate-700 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500 transition-colors w-full"
                        />
                    </div>
                </div>
            </div>

            {/* Mobile Status Tabs */}
            <div className="md:hidden grid grid-cols-4 gap-1.5 bg-slate-950/70 p-1 rounded-xl border border-slate-800 mb-4 shrink-0">
                {[
                    { id: 'pending', label: 'Pending', count: pending.length, activeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
                    { id: 'missing_docs', label: 'Missing', count: missingDocs.length, activeClass: 'bg-red-500/20 text-red-300 border-red-500/30' },
                    { id: 'approved', label: 'Approved', count: approved.length, activeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
                    { id: 'closed', label: 'Closed', count: closed.length, activeClass: 'bg-slate-500/20 text-slate-200 border-slate-500/30' },
                ].map((tab) => (
                    <button
                        key={tab.id}
                        type="button"
                        onClick={() => setMobileStatusTab(tab.id)}
                        className={`py-2 px-2 rounded-lg text-xs font-bold border transition-colors flex items-center justify-center gap-1.5 ${
                            mobileStatusTab === tab.id
                                ? tab.activeClass
                                : 'border-transparent text-slate-400 hover:text-slate-200'
                        }`}
                    >
                        <span>{tab.label}</span>
                        <span className="bg-slate-900/80 px-1.5 py-0.5 rounded-full text-[11px]">{tab.count}</span>
                    </button>
                ))}
            </div>

            {/* Mobile Single-Column List */}
            <div className="md:hidden space-y-3 pb-4">
                {mobileActiveList.map((req) => (
                    <RequestCard
                        key={req.id}
                        req={req}
                        onClick={() => setSelectedRequest(req)}
                        isSelected={selectedRequest?.id === req.id}
                    />
                ))}
                {mobileActiveList.length === 0 && (
                    <div className="text-center text-slate-500 text-sm py-10 bg-slate-800/20 border border-slate-800 rounded-2xl">
                        No requests in this queue.
                    </div>
                )}
            </div>

            <div className="flex gap-6 flex-1 min-h-0 md:overflow-hidden">
                {/* Desktop Kanban Board */}
                <div className={`hidden md:flex gap-6 overflow-x-auto pb-4 transition-all duration-300 ${selectedRequest ? 'md:w-1/2' : 'w-full'}`}>

                    {/* Pending Column */}
                    <div className="flex-1 min-w-[320px] bg-slate-800/20 border border-slate-700/50 rounded-2xl flex flex-col">
                        <div className="p-4 border-b border-slate-700/50 flex items-center justify-between shrink-0">
                            <h2 className="font-semibold text-white flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-amber-400"></span>
                                Pending Review
                            </h2>
                            <span className="bg-slate-800 text-slate-300 text-xs py-1 px-2.5 rounded-full font-medium">{pending.length}</span>
                        </div>
                        <div className="p-4 flex-1 overflow-y-auto space-y-4">
                            {pending.map(req => (
                                <RequestCard key={req.id} req={req} onClick={() => setSelectedRequest(req)} isSelected={selectedRequest?.id === req.id} />
                            ))}
                            {pending.length === 0 && <div className="text-center text-slate-500 text-sm mt-8">No pending requests</div>}
                        </div>
                    </div>

                    {/* Missing Docs Column */}
                    <div className="flex-1 min-w-[320px] bg-slate-800/20 border border-slate-700/50 rounded-2xl flex flex-col">
                        <div className="p-4 border-b border-slate-700/50 flex items-center justify-between shrink-0">
                            <h2 className="font-semibold text-white flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-red-400"></span>
                                Missing Docs
                            </h2>
                            <span className="bg-slate-800 text-slate-300 text-xs py-1 px-2.5 rounded-full font-medium">{missingDocs.length}</span>
                        </div>
                        <div className="p-4 flex-1 overflow-y-auto space-y-4">
                            {missingDocs.map(req => (
                                <RequestCard key={req.id} req={req} onClick={() => setSelectedRequest(req)} isSelected={selectedRequest?.id === req.id} />
                            ))}
                            {missingDocs.length === 0 && <div className="text-center text-slate-500 text-sm mt-8">No missing docs</div>}
                        </div>
                    </div>

                    {/* Approved Column */}
                    <div className="flex-1 min-w-[320px] bg-slate-800/20 border border-slate-700/50 rounded-2xl flex flex-col opacity-60 hover:opacity-100 transition-opacity">
                        <div className="p-4 border-b border-slate-700/50 flex items-center justify-between shrink-0">
                            <h2 className="font-semibold text-white flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                                Approved
                            </h2>
                            <span className="bg-slate-800 text-slate-300 text-xs py-1 px-2.5 rounded-full font-medium">{approved.length}</span>
                        </div>
                        <div className="p-4 flex-1 overflow-y-auto space-y-4">
                            {approved.map(req => (
                                <RequestCard key={req.id} req={req} onClick={() => setSelectedRequest(req)} isSelected={selectedRequest?.id === req.id} />
                            ))}
                        </div>
                    </div>

                    {/* Closed Column: rejected or expired */}
                    <div className="flex-1 min-w-[320px] bg-slate-800/20 border border-slate-700/50 rounded-2xl flex flex-col opacity-60 hover:opacity-100 transition-opacity">
                        <div className="p-4 border-b border-slate-700/50 flex items-center justify-between shrink-0">
                            <h2 className="font-semibold text-white flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-slate-400"></span>
                                Rejected / Expired
                            </h2>
                            <span className="bg-slate-800 text-slate-300 text-xs py-1 px-2.5 rounded-full font-medium">{closed.length}</span>
                        </div>
                        <div className="p-4 flex-1 overflow-y-auto space-y-4">
                            {closed.map(req => (
                                <RequestCard key={req.id} req={req} onClick={() => setSelectedRequest(req)} isSelected={selectedRequest?.id === req.id} />
                            ))}
                        </div>
                    </div>
                </div>

                {/* Verification Tool Sidebar (Full-screen sheet on mobile, split pane on md+) */}
                {selectedRequest && (
                    <div className="fixed inset-0 z-[60] md:static md:z-auto w-full md:w-1/2 bg-slate-900 md:bg-slate-800/50 md:border border-slate-700 md:rounded-2xl flex flex-col overflow-hidden animate-in slide-in-from-right-8 duration-300">
                        <div className="p-4 border-b border-slate-700 flex justify-between items-center bg-slate-950 md:bg-slate-800/80 shrink-0">
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setSelectedRequest(null)}
                                    className="md:hidden inline-flex items-center gap-1 text-slate-300 hover:text-white px-2 py-1.5 rounded-lg bg-slate-800 text-xs font-semibold"
                                >
                                    <ArrowLeft className="w-4 h-4" /> Back
                                </button>
                                <h3 className="font-semibold text-white">Verification Tool</h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedRequest(null)}
                                aria-label="Close verification tool"
                                className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] text-slate-400 hover:text-white transition-colors"
                            >
                                <XCircle className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="p-6 flex-1 overflow-y-auto">
                            <div className="mb-6">
                                <h2 className="text-2xl font-bold text-white mb-2">{selectedRequest.businessName}</h2>
                                <div className="flex flex-col gap-1 text-sm text-slate-400">
                                    <p>Requested by: <span className="text-slate-300">{selectedRequest.requester}</span></p>
                                    <p>Email: <span className="text-slate-300">{selectedRequest.email}</span></p>
                                    <p>
                                        Phone: <span className="text-slate-300">{selectedRequest.phone}</span>{' '}
                                        {selectedRequest.phoneVerified ? (
                                            <span className="text-emerald-400 text-xs">(verified on WhatsApp)</span>
                                        ) : (
                                            <span className="text-amber-300 text-xs">(not verified)</span>
                                        )}
                                    </p>
                                    <p>Submitted: <span className="text-slate-300">{selectedRequest.date}</span></p>
                                </div>
                            </div>

                            <div className="mb-8">
                                <h4 className="text-sm font-medium text-slate-300 mb-3 flex items-center gap-2">
                                    <FileImage className="w-4 h-4" /> {proofLabel(selectedRequest.proofType)}
                                </h4>
                                {selectedRequest.proofType === 'shop_front' && (
                                    <p className="text-xs text-slate-400 mb-3">
                                        The photo should show the shop front and a paper with the code{' '}
                                        <span dir="ltr" className="font-mono text-base text-amber-300 tracking-widest">{selectedRequest.claimCode || '—'}</span>
                                        . Reject or ask again if the code or the shop does not match.
                                    </p>
                                )}
                                {selectedRequest.documentUrl ? (
                                    <div className="bg-slate-900 border border-slate-700 rounded-lg p-2 overflow-hidden">
                                        {selectedRequest.mimeType?.startsWith('image/') || selectedRequest.documentUrl.match(/\.(jpg|jpeg|png|gif|webp)$/i) ? (
                                            <a href={selectedRequest.documentUrl} target="_blank" rel="noopener noreferrer">
                                                <img
                                                    src={selectedRequest.documentUrl}
                                                    alt="Commercial License"
                                                    className="w-full rounded-md object-contain max-h-[400px] hover:opacity-90 transition-opacity cursor-zoom-in"
                                                />
                                            </a>
                                        ) : (
                                            <div className="flex flex-col items-center justify-center py-8">
                                                <FileImage className="w-12 h-12 text-slate-500 mb-3" />
                                                <p className="text-sm text-slate-400 mb-3">Document uploaded</p>
                                                <a
                                                    href={selectedRequest.documentUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="bg-slate-700 hover:bg-slate-600 px-4 py-2 rounded-md text-xs font-medium text-white transition-colors"
                                                >
                                                    View / Download Document
                                                </a>
                                            </div>
                                        )}
                                    </div>
                                ) : (
                                    <div className="bg-slate-900 border border-slate-700 rounded-lg p-6 flex flex-col items-center justify-center text-center">
                                        <FileImage className="w-12 h-12 text-slate-600 mb-2" />
                                        <span className="text-sm text-slate-500">No document uploaded</span>
                                    </div>
                                )}
                            </div>

                            {selectedRequest.otherOpenClaims > 0 && (
                                <div className="mb-6 bg-amber-950/30 border border-amber-800/50 rounded-lg p-4 flex gap-3">
                                    <Users className="w-5 h-5 text-amber-400 shrink-0" />
                                    <p className="text-sm text-amber-200/90">
                                        {selectedRequest.otherOpenClaims} other {selectedRequest.otherOpenClaims === 1 ? 'person also claims' : 'people also claim'} this business.
                                        Approving this claim closes theirs.
                                    </p>
                                </div>
                            )}

                            {selectedRequest.note && (
                                <div className="mb-8 bg-slate-900 border border-slate-700 rounded-lg p-4">
                                    <h4 className="text-sm font-medium text-slate-300 mb-1">Last note to the owner</h4>
                                    <p className="text-sm text-slate-400">{selectedRequest.note}</p>
                                    {selectedRequest.reviewer && (
                                        <p className="text-xs text-slate-500 mt-2">
                                            {selectedRequest.reviewer}{selectedRequest.reviewedAt ? `, ${selectedRequest.reviewedAt}` : ''}
                                            {selectedRequest.status === 'missing_docs' && selectedRequest.expiresAt ? ` · closes ${selectedRequest.expiresAt} without a new document` : ''}
                                        </p>
                                    )}
                                </div>
                            )}

                        </div>

                        {/* Verdict Actions */}
                        <ClaimVerdict
                            key={selectedRequest.id}
                            request={selectedRequest}
                            isSaving={isSaving}
                            onDecide={(decision, note) => updateStatus(selectedRequest.id, decision, note)}
                        />
                    </div>
                )}
            </div>
        </div>
    )
}

function RequestCard({ req, onClick, isSelected }) {
    return (
        <div
            onClick={onClick}
            className={`p-4 rounded-xl border cursor-pointer transition-all duration-200 ${isSelected
                ? 'bg-slate-700 border-emerald-500/50 shadow-[0_0_15px_rgba(16,185,129,0.1)]'
                : 'bg-slate-900/50 border-slate-700/50 hover:border-slate-600 hover:bg-slate-800/50'
                }`}
        >
            <h3 className="font-medium text-slate-200 mb-1 line-clamp-1">{req.businessName}</h3>
            <p className="text-xs text-slate-400 mb-3">{req.requester}</p>
            <div className="flex justify-between items-center text-xs">
                <span className="text-slate-500 flex items-center gap-1">
                    <CheckCircle2 className={`w-3 h-3 ${req.status === 'approved' ? 'text-emerald-500' : 'text-slate-600'}`} />
                    {req.date}
                </span>
                <span className="flex items-center gap-1.5">
                    {req.otherOpenClaims > 0 && (
                        <span className="text-amber-300 bg-amber-400/10 px-2 py-0.5 rounded text-[10px] font-medium border border-amber-500/20">
                            {req.otherOpenClaims + 1} claimants
                        </span>
                    )}
                    {req.status === 'missing_docs' && (
                        <span className="text-red-400 bg-red-400/10 px-2 py-0.5 rounded text-[10px] font-medium border border-red-500/20">Missing Docs</span>
                    )}
                    {req.status === 'rejected' && (
                        <span className="text-slate-300 bg-slate-400/10 px-2 py-0.5 rounded text-[10px] font-medium border border-slate-500/20">Rejected</span>
                    )}
                    {req.status === 'expired' && (
                        <span className="text-slate-300 bg-slate-400/10 px-2 py-0.5 rounded text-[10px] font-medium border border-slate-500/20">Expired</span>
                    )}
                </span>
            </div>
        </div>
    )
}
