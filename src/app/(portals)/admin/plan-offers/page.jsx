'use client'

import { useState, useEffect, useCallback } from 'react'
import { Gift, Copy, Send, PauseCircle, PlayCircle, XCircle, Loader2 } from 'lucide-react'
import { useTagdeer } from '@/context/TagdeerContext'
import { offerSummary, funnelRate } from '@/lib/planOffers'

const ADMIN_HEADERS = { 'Content-Type': 'application/json', 'X-Requested-With': 'TagdeerAdmin' }

const STATE_LABEL = {
    open: ['Taking shops', 'bg-emerald-900/60 text-emerald-200'],
    paused: ['Paused', 'bg-amber-900/60 text-amber-200'],
    full: ['Full', 'bg-sky-900/60 text-sky-200'],
    ended: ['Ended', 'bg-slate-800 text-slate-400'],
    cancelled: ['Cancelled', 'bg-slate-800 text-slate-400'],
}

function fmtDate(value) {
    if (!value) return ''
    return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Tripoli' })
}

/**
 * Free-plan offers (PL-3): "Pro for N months" with an exact number of places.
 * Share the public link, or attach the offer to a claim link on Claim links.
 * The free months start when the shop's claim is approved; at the end the shop
 * moves to Free, with nothing charged and nothing deleted.
 */
export default function PlanOffersPage() {
    const { showToast } = useTagdeer()
    const [offers, setOffers] = useState([])
    const [loading, setLoading] = useState(true)
    const [denied, setDenied] = useState(false)
    const [form, setForm] = useState({ name: '', tier: 'Pro', months: 3, maxUses: 20, days: 60 })
    const [making, setMaking] = useState(false)
    const [msgLang, setMsgLang] = useState('ar')
    const [openId, setOpenId] = useState(null)

    const toast = useCallback((msg, kind) => { if (showToast) showToast(msg, kind) }, [showToast])

    const load = useCallback(async () => {
        try {
            const res = await fetch('/api/admin/plan-offers')
            const json = await res.json().catch(() => ({}))
            if (res.status === 403) setDenied(true)
            else if (res.ok) setOffers(json.offers || [])
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => { load() }, [load])

    const make = async () => {
        setMaking(true)
        try {
            const res = await fetch('/api/admin/plan-offers', {
                method: 'POST',
                headers: ADMIN_HEADERS,
                body: JSON.stringify(form),
            })
            const json = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(json.error || 'Could not make the offer')
            toast('Offer made. Share its link below.')
            setForm((f) => ({ ...f, name: '' }))
            setOpenId(json.offer?.id || null)
            load()
        } catch (e) {
            toast(e.message, 'error')
        } finally {
            setMaking(false)
        }
    }

    const setStatus = async (offer, status) => {
        if (status === 'cancelled' && !window.confirm(`Cancel "${offer.name}"? Shops that saved it but have not started lose it. Free plans already running continue to their end date.`)) return
        const res = await fetch('/api/admin/plan-offers', {
            method: 'PATCH',
            headers: ADMIN_HEADERS,
            body: JSON.stringify({ offerId: offer.id, status }),
        })
        const json = await res.json().catch(() => ({}))
        if (!res.ok) { toast(json.error || 'Could not change the offer', 'error'); return }
        toast(status === 'paused' ? 'Offer paused' : status === 'active' ? 'Offer taking shops again' : 'Offer cancelled')
        load()
    }

    const copy = async (text, what) => {
        try {
            await navigator.clipboard.writeText(text)
            toast(`${what} copied`)
        } catch {
            toast('Could not copy. Select the text and copy it.', 'error')
        }
    }

    const field = (key, value) => setForm((f) => ({ ...f, [key]: value }))
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, parseInt(v, 10) || lo))

    if (denied) {
        return (
            <div className="p-8 max-w-3xl mx-auto text-slate-300">
                Only admins can give plans away. Ask an admin to make an offer for you.
            </div>
        )
    }

    return (
        <div className="p-4 md:p-8 max-w-5xl mx-auto text-slate-100">
            <div className="flex items-center gap-3 mb-2">
                <Gift className="w-6 h-6 text-emerald-400" />
                <h1 className="text-2xl font-bold">Free-plan offers</h1>
            </div>
            <p className="text-sm text-slate-400 mb-6">
                Give shops a paid plan free for a few months. The free months start when the shop's claim is approved, with the plan's full limits. Shops get a reminder a week and a day before the end, then move to Free: nothing is charged and nothing is deleted. One free plan per business, per phone and per account, and it never replaces a paid plan.
            </p>

            <section className="rounded-2xl bg-slate-900 border border-slate-800 p-5 mb-8">
                <h2 className="font-bold mb-4">New offer</h2>
                <div className="grid md:grid-cols-5 gap-3">
                    <label className="md:col-span-2 text-xs text-slate-400">Name (for you, not shown to shops)
                        <input value={form.name} maxLength={80} onChange={(e) => field('name', e.target.value)} placeholder="Ramadan shops in Tripoli"
                            className="w-full mt-1 px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-100" />
                    </label>
                    <label className="text-xs text-slate-400">Plan
                        <select value={form.tier} onChange={(e) => field('tier', e.target.value)}
                            className="w-full mt-1 px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-100">
                            <option value="Pro">Pro</option>
                            <option value="Enterprise">Business</option>
                        </select>
                    </label>
                    <label className="text-xs text-slate-400">Free months (1 to 12)
                        <input type="number" min={1} max={12} value={form.months} onChange={(e) => field('months', clamp(e.target.value, 1, 12))}
                            className="w-full mt-1 px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-100" />
                    </label>
                    <label className="text-xs text-slate-400">Places
                        <input type="number" min={1} max={10000} value={form.maxUses} onChange={(e) => field('maxUses', clamp(e.target.value, 1, 10000))}
                            className="w-full mt-1 px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-100" />
                    </label>
                </div>
                <div className="flex flex-col md:flex-row md:items-end gap-3 mt-3">
                    <label className="text-xs text-slate-400 md:w-56">Shops can join for (days)
                        <input type="number" min={1} max={365} value={form.days} onChange={(e) => field('days', clamp(e.target.value, 1, 365))}
                            className="w-full mt-1 px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-slate-100" />
                    </label>
                    <button type="button" onClick={make} disabled={!form.name.trim() || making}
                        className="md:ml-auto px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 font-bold flex items-center justify-center gap-2">
                        {making ? <Loader2 className="w-4 h-4 animate-spin" /> : <Gift className="w-4 h-4" />}
                        Make the offer
                    </button>
                </div>
            </section>

            <h2 className="font-bold mb-3">Offers</h2>
            {loading ? (
                <div className="text-slate-500 text-sm">Loading…</div>
            ) : offers.length === 0 ? (
                <div className="text-slate-500 text-sm">No offers yet.</div>
            ) : (
                <ul className="space-y-3">
                    {offers.map((o) => {
                        const [label, cls] = STATE_LABEL[o.state] || ['', '']
                        const open = openId === o.id
                        const message = msgLang === 'ar' ? o.messageAr : o.messageEn
                        const steps = [
                            ['Opened', o.opened, null],
                            ['Joined', o.joined, funnelRate(o.joined, o.opened)],
                            ['Started', o.started, funnelRate(o.started, o.joined)],
                            ['Paid', o.paid, funnelRate(o.paid, o.started)],
                        ]
                        return (
                            <li key={o.id} className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                                <div className="flex flex-wrap items-center gap-3">
                                    <div className="min-w-0 flex-1">
                                        <div className="font-semibold">{o.name}</div>
                                        <div className="text-xs text-slate-500">
                                            {offerSummary(o, 'en')} · {o.uses_count} of {o.max_uses} places used · join by {fmtDate(o.ends_at)}
                                            {o.claim_links > 0 ? ` · on ${o.claim_links} claim link${o.claim_links === 1 ? '' : 's'}` : ''}
                                        </div>
                                    </div>
                                    <span className={`text-xs px-2 py-1 rounded-full whitespace-nowrap ${cls}`}>{label}</span>
                                    {o.status === 'active' && (
                                        <button type="button" onClick={() => setStatus(o, 'paused')} aria-label="Pause offer" title="Pause: nobody new can join" className="text-slate-400 hover:text-amber-300">
                                            <PauseCircle className="w-5 h-5" />
                                        </button>
                                    )}
                                    {o.status === 'paused' && (
                                        <button type="button" onClick={() => setStatus(o, 'active')} aria-label="Resume offer" title="Take shops again" className="text-slate-400 hover:text-emerald-300">
                                            <PlayCircle className="w-5 h-5" />
                                        </button>
                                    )}
                                    {o.status !== 'cancelled' && (
                                        <button type="button" onClick={() => setStatus(o, 'cancelled')} aria-label="Cancel offer" title="Cancel" className="text-slate-400 hover:text-red-400">
                                            <XCircle className="w-5 h-5" />
                                        </button>
                                    )}
                                </div>

                                <div className="grid grid-cols-4 gap-2 mt-3">
                                    {steps.map(([name, value, rate]) => (
                                        <div key={name} className="rounded-xl bg-slate-950 border border-slate-800 p-3">
                                            <div className="text-[11px] text-slate-400">{name}</div>
                                            <div className="text-xl font-black">{value}</div>
                                            {rate !== null && <div className="text-[11px] text-slate-500">{rate}% of the step before</div>}
                                        </div>
                                    ))}
                                </div>
                                {(o.running > 0 || o.waiting > 0 || o.turned_away > 0) && (
                                    <div className="text-xs text-slate-500 mt-2">
                                        {o.running} running now · {o.waiting} waiting for claim approval · {o.turned_away} turned away by the rules
                                    </div>
                                )}

                                {o.state === 'open' && (
                                    <button type="button" onClick={() => setOpenId(open ? null : o.id)} className="text-xs text-emerald-400 hover:underline mt-3">
                                        {open ? 'Hide link' : 'Show link and message'}
                                    </button>
                                )}
                                {open && o.state === 'open' && (
                                    <div className="mt-3">
                                        <div dir="ltr" className="text-xs break-all bg-slate-950 border border-slate-800 rounded-xl p-3 mb-3">{o.link}</div>
                                        <div className="flex gap-2 mb-3">
                                            <button type="button" onClick={() => copy(o.link, 'Link')} className="flex-1 py-2 rounded-xl border border-slate-700 text-sm flex items-center justify-center gap-2">
                                                <Copy className="w-4 h-4" /> Copy link
                                            </button>
                                            <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer"
                                                className="flex-1 py-2 rounded-xl bg-emerald-700 text-sm flex items-center justify-center gap-2">
                                                <Send className="w-4 h-4" /> WhatsApp
                                            </a>
                                        </div>
                                        <div className="flex gap-2 text-xs mb-2">
                                            {[['ar', 'Arabic message'], ['en', 'English message']].map(([l, text]) => (
                                                <button key={l} type="button" onClick={() => setMsgLang(l)} className={`px-3 py-1 rounded-full ${msgLang === l ? 'bg-slate-700 text-white' : 'text-slate-400'}`}>{text}</button>
                                            ))}
                                        </div>
                                        <div dir={msgLang === 'ar' ? 'rtl' : 'ltr'} className="text-sm bg-slate-950 border border-slate-800 rounded-xl p-3 mb-2 whitespace-pre-wrap">{message}</div>
                                        <button type="button" onClick={() => copy(message, 'Message')} className="text-xs text-emerald-400 hover:underline">Copy message</button>
                                    </div>
                                )}
                            </li>
                        )
                    })}
                </ul>
            )}
        </div>
    )
}
