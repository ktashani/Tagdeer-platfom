'use client'

import { useState, useEffect, useCallback } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Link2, Search, Copy, Send, XCircle, Store, Loader2 } from 'lucide-react'
import { useTagdeer } from '@/context/TagdeerContext'
import { inviteStatus, inviteFunnel } from '@/lib/businessClaims'
import { offerSummary } from '@/lib/planOffers'

const ADMIN_HEADERS = { 'Content-Type': 'application/json', 'X-Requested-With': 'TagdeerAdmin' }

const STATUS_LABEL = {
    sent: ['Not opened', 'bg-slate-700 text-slate-200'],
    opened: ['Opened', 'bg-sky-900/60 text-sky-200'],
    used: ['Used', 'bg-emerald-900/60 text-emerald-200'],
    claimed: ['Owner found', 'bg-emerald-900/40 text-emerald-300'],
    expired: ['Expired', 'bg-slate-800 text-slate-400'],
    cancelled: ['Cancelled', 'bg-slate-800 text-slate-400'],
}

const MODE_LABEL = { in_person: 'In person', remote: 'Remote' }

function fmtDate(value) {
    if (!value) return ''
    return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Africa/Tripoli' })
}

/**
 * Claim links (claim review step C). An admin makes a one-use link for one
 * business and hands it to the owner as a QR code at the shop, or by WhatsApp.
 * In person: the owner verifies their phone and the business is theirs at once.
 * Remote: the owner sends proof, and the claim joins the Requests queue.
 */
export default function ClaimLinksPage() {
    const { showToast } = useTagdeer()
    const [invites, setInvites] = useState([])
    const [loading, setLoading] = useState(true)
    const [query, setQuery] = useState('')
    const [results, setResults] = useState([])
    const [searching, setSearching] = useState(false)
    const [business, setBusiness] = useState(null)
    const [mode, setMode] = useState('in_person')
    const [days, setDays] = useState(30)
    const [making, setMaking] = useState(false)
    const [made, setMade] = useState(null)
    const [msgLang, setMsgLang] = useState('ar')
    const [offers, setOffers] = useState([])
    const [offerId, setOfferId] = useState('')

    const toast = useCallback((msg, kind) => { if (showToast) showToast(msg, kind) }, [showToast])

    const loadInvites = useCallback(async () => {
        try {
            const res = await fetch('/api/admin/claim-invites')
            const json = await res.json().catch(() => ({}))
            if (res.ok) setInvites(json.invites || [])
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => { loadInvites() }, [loadInvites])

    // Free-plan offers that still take shops (PL-3). Only admins see them.
    useEffect(() => {
        (async () => {
            const res = await fetch('/api/admin/plan-offers')
            const json = await res.json().catch(() => ({}))
            if (res.ok) setOffers((json.offers || []).filter((o) => o.state === 'open'))
        })()
    }, [])

    useEffect(() => {
        const term = query.trim()
        if (term.length < 2) { setResults([]); return }
        let cancelled = false
        setSearching(true)
        const timer = setTimeout(async () => {
            const res = await fetch(`/api/admin/claim-invites?q=${encodeURIComponent(term)}`)
            const json = await res.json().catch(() => ({}))
            if (!cancelled) {
                setResults(json.businesses || [])
                setSearching(false)
            }
        }, 300)
        return () => { cancelled = true; clearTimeout(timer) }
    }, [query])

    const makeLink = async () => {
        if (!business) return
        setMaking(true)
        try {
            const res = await fetch('/api/admin/claim-invites', {
                method: 'POST',
                headers: ADMIN_HEADERS,
                body: JSON.stringify({ businessId: business.id, mode, days, offerId: offerId || undefined }),
            })
            const json = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(json.error || 'Could not make the claim link')
            setMade(json.invite)
            setBusiness(null)
            setQuery('')
            loadInvites()
        } catch (e) {
            toast(e.message, 'error')
        } finally {
            setMaking(false)
        }
    }

    const cancelInvite = async (id) => {
        if (!window.confirm('Cancel this claim link? The owner will not be able to use it.')) return
        const res = await fetch('/api/admin/claim-invites/cancel', {
            method: 'POST',
            headers: ADMIN_HEADERS,
            body: JSON.stringify({ inviteId: id }),
        })
        const json = await res.json().catch(() => ({}))
        if (!res.ok) { toast(json.error || 'Could not cancel the claim link', 'error'); return }
        if (made?.id === id) setMade(null)
        toast('Claim link cancelled')
        loadInvites()
    }

    const copy = async (text, what) => {
        try {
            await navigator.clipboard.writeText(text)
            toast(`${what} copied`)
        } catch {
            toast('Could not copy. Select the text and copy it.', 'error')
        }
    }

    const funnel = inviteFunnel(invites)
    const message = made ? (msgLang === 'ar' ? made.messageAr : made.messageEn) : ''

    return (
        <div className="p-4 md:p-8 max-w-5xl mx-auto text-slate-100">
            <div className="flex items-center gap-3 mb-2">
                <Link2 className="w-6 h-6 text-emerald-400" />
                <h1 className="text-2xl font-bold">Claim links</h1>
            </div>
            <p className="text-sm text-slate-400 mb-6">
                Make a one-use link for one business and give it to the owner. An in-person link makes them the owner as soon as they verify their phone, so only make it while you are with them at the shop. A remote link sends their proof to Requests for review.
            </p>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-8">
                {[['Links made', funnel.made], ['Opened', funnel.opened], ['Used', funnel.used], ['Still open', funnel.open]].map(([label, value]) => (
                    <div key={label} className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                        <div className="text-xs text-slate-400">{label}</div>
                        <div className="text-2xl font-black">{value}</div>
                    </div>
                ))}
            </div>

            <div className="grid md:grid-cols-2 gap-6 mb-10">
                <section className="rounded-2xl bg-slate-900 border border-slate-800 p-5">
                    <h2 className="font-bold mb-4">New claim link</h2>

                    {business ? (
                        <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-800 mb-4">
                            <div className="flex items-center gap-2 min-w-0">
                                <Store className="w-4 h-4 text-emerald-400 shrink-0" />
                                <div className="min-w-0">
                                    <div className="font-semibold truncate">{business.name}</div>
                                    {business.region && <div className="text-xs text-slate-400">{business.region}</div>}
                                </div>
                            </div>
                            <button type="button" onClick={() => setBusiness(null)} className="text-xs text-slate-400 hover:text-white">Change</button>
                        </div>
                    ) : (
                        <div className="mb-4">
                            <label htmlFor="claim-link-search" className="text-xs text-slate-400">Business with no owner yet</label>
                            <div className="relative mt-1">
                                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                                <input
                                    id="claim-link-search"
                                    value={query}
                                    onChange={(e) => setQuery(e.target.value)}
                                    placeholder="Type the business name"
                                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm"
                                />
                            </div>
                            {searching && <div className="text-xs text-slate-500 mt-2">Searching…</div>}
                            {results.length > 0 && (
                                <ul className="mt-2 max-h-56 overflow-y-auto rounded-xl border border-slate-800 divide-y divide-slate-800">
                                    {results.map((b) => (
                                        <li key={b.id}>
                                            <button type="button" onClick={() => { setBusiness(b); setResults([]) }} className="w-full text-left px-3 py-2 hover:bg-slate-800">
                                                <div className="text-sm font-semibold">{b.name}</div>
                                                <div className="text-xs text-slate-500">{[b.region, b.category].filter(Boolean).join(' · ')}</div>
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                            {!searching && query.trim().length >= 2 && results.length === 0 && (
                                <div className="text-xs text-slate-500 mt-2">No business without an owner matches that name.</div>
                            )}
                        </div>
                    )}

                    <div className="text-xs text-slate-400 mb-1">How you give it</div>
                    <div className="grid grid-cols-2 gap-2 mb-4" role="radiogroup">
                        {['in_person', 'remote'].map((m) => (
                            <button
                                key={m}
                                type="button"
                                role="radio"
                                aria-checked={mode === m}
                                onClick={() => setMode(m)}
                                className={`p-3 rounded-xl border text-sm font-semibold ${mode === m ? 'border-emerald-500 bg-emerald-900/30' : 'border-slate-700'}`}
                            >
                                {MODE_LABEL[m]}
                                <div className="text-[11px] font-normal text-slate-400 mt-1">
                                    {m === 'in_person' ? 'At the shop, approved at once' : 'By WhatsApp, reviewed with proof'}
                                </div>
                            </button>
                        ))}
                    </div>

                    <label htmlFor="claim-link-days" className="text-xs text-slate-400">Valid for (days)</label>
                    <input
                        id="claim-link-days"
                        type="number"
                        min={1}
                        max={90}
                        value={days}
                        onChange={(e) => setDays(Math.max(1, Math.min(90, parseInt(e.target.value, 10) || 1)))}
                        className="w-full mt-1 mb-5 px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm"
                    />

                    {offers.length > 0 && (
                        <>
                            <label htmlFor="claim-link-offer" className="text-xs text-slate-400">Free plan with this link (optional)</label>
                            <select
                                id="claim-link-offer"
                                value={offerId}
                                onChange={(e) => setOfferId(e.target.value)}
                                className="w-full mt-1 mb-5 px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm"
                            >
                                <option value="">No free plan</option>
                                {offers.map((o) => (
                                    <option key={o.id} value={o.id}>
                                        {o.name}: {offerSummary(o, 'en')} ({o.max_uses - o.uses_count} places left)
                                    </option>
                                ))}
                            </select>
                        </>
                    )}

                    <button
                        type="button"
                        onClick={makeLink}
                        disabled={!business || making}
                        className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 font-bold flex items-center justify-center gap-2"
                    >
                        {making ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />}
                        Make the link
                    </button>
                </section>

                <section className="rounded-2xl bg-slate-900 border border-slate-800 p-5">
                    {made ? (
                        <div>
                            <h2 className="font-bold mb-1">{made.businessName}</h2>
                            <div className="text-xs text-slate-400 mb-4">
                                {MODE_LABEL[made.mode]} link, valid until {fmtDate(made.expiresAt)}. This is the only time the link is shown, so share it now.
                                {made.offer && <> It comes with {offerSummary(made.offer, 'en')}, starting when the claim is approved.</>}
                            </div>
                            <div className="bg-white p-4 rounded-2xl w-fit mx-auto mb-4">
                                <QRCodeSVG value={made.link} size={200} level="M" />
                            </div>
                            <div dir="ltr" className="text-xs break-all bg-slate-950 border border-slate-800 rounded-xl p-3 mb-3">{made.link}</div>
                            <div className="flex gap-2 mb-4">
                                <button type="button" onClick={() => copy(made.link, 'Link')} className="flex-1 py-2 rounded-xl border border-slate-700 text-sm flex items-center justify-center gap-2">
                                    <Copy className="w-4 h-4" /> Copy link
                                </button>
                                <a
                                    href={`https://wa.me/?text=${encodeURIComponent(message)}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex-1 py-2 rounded-xl bg-emerald-700 text-sm flex items-center justify-center gap-2"
                                >
                                    <Send className="w-4 h-4" /> WhatsApp
                                </a>
                            </div>
                            <div className="flex gap-2 text-xs mb-2">
                                {[['ar', 'Arabic message'], ['en', 'English message']].map(([l, label]) => (
                                    <button key={l} type="button" onClick={() => setMsgLang(l)} className={`px-3 py-1 rounded-full ${msgLang === l ? 'bg-slate-700 text-white' : 'text-slate-400'}`}>{label}</button>
                                ))}
                            </div>
                            <div dir={msgLang === 'ar' ? 'rtl' : 'ltr'} className="text-sm bg-slate-950 border border-slate-800 rounded-xl p-3 mb-2 whitespace-pre-wrap">{message}</div>
                            <button type="button" onClick={() => copy(message, 'Message')} className="text-xs text-emerald-400 hover:underline">Copy message</button>
                        </div>
                    ) : (
                        <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 text-sm py-10">
                            <Link2 className="w-10 h-10 mb-3 opacity-40" />
                            The QR code, link and WhatsApp message show here after you make a link.
                        </div>
                    )}
                </section>
            </div>

            <h2 className="font-bold mb-3">Links made</h2>
            {loading ? (
                <div className="text-slate-500 text-sm">Loading…</div>
            ) : invites.length === 0 ? (
                <div className="text-slate-500 text-sm">No claim links yet.</div>
            ) : (
                <ul className="divide-y divide-slate-800 rounded-2xl border border-slate-800 overflow-hidden">
                    {invites.map((inv) => {
                        const st = inviteStatus(inv)
                        const [label, cls] = STATUS_LABEL[st] || ['', '']
                        const canCancel = st === 'sent' || st === 'opened'
                        return (
                            <li key={inv.id} className="flex items-center gap-3 p-3 bg-slate-900">
                                <div className="min-w-0 flex-1">
                                    <div className="font-semibold truncate">{inv.business_name || 'Business removed'}</div>
                                    <div className="text-xs text-slate-500">
                                        {MODE_LABEL[inv.mode]} · made {fmtDate(inv.created_at)} · until {fmtDate(inv.expires_at)}
                                        {inv.open_count > 0 ? ` · opened ${inv.open_count}×` : ''}
                                        {inv.offer_id ? ' · with a free plan' : ''}
                                    </div>
                                </div>
                                <span className={`text-xs px-2 py-1 rounded-full whitespace-nowrap ${cls}`}>{label}</span>
                                {canCancel && (
                                    <button type="button" onClick={() => cancelInvite(inv.id)} aria-label="Cancel link" className="text-slate-500 hover:text-red-400">
                                        <XCircle className="w-5 h-5" />
                                    </button>
                                )}
                            </li>
                        )
                    })}
                </ul>
            )}
        </div>
    )
}
