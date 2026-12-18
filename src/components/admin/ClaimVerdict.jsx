'use client'

import { useState } from 'react'
import { CheckCircle2, FileImage, Ban } from 'lucide-react'
import { allowedDecisions } from '@/lib/businessClaims'

/**
 * The admin's decision on one business claim: approve, ask for another
 * document, or reject. Asking for a document and rejecting need a note,
 * because the owner reads it in their notification.
 */
export default function ClaimVerdict({ request, isSaving, onDecide }) {
    const [note, setNote] = useState('')
    const decisions = allowedDecisions(request.status)
    if (decisions.length === 0) return null

    const needsNote = !note.trim()
    return (
        <div className="p-4 md:p-6 pb-[calc(1rem+env(safe-area-inset-bottom))] border-t border-slate-700 bg-slate-950 md:bg-slate-800/80 shrink-0">
            <label htmlFor="claim-note" className="block text-xs font-medium text-slate-400 mb-1.5">
                Note to the owner (needed to ask for a document or to reject)
            </label>
            <textarea
                id="claim-note"
                value={note}
                maxLength={1000}
                rows={2}
                onChange={(e) => setNote(e.target.value)}
                placeholder="For example: the licence photo is too blurry to read the name."
                className="w-full mb-3 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
            />
            <div className="flex flex-col sm:flex-row gap-3">
                {decisions.includes('approved') && (
                    <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => onDecide('approved', note)}
                        className="flex-1 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-white font-semibold py-3 flex items-center justify-center gap-2 rounded-xl transition-colors"
                    >
                        <CheckCircle2 className="w-5 h-5" /> Approve
                    </button>
                )}
                {decisions.includes('missing_docs') && (
                    <button
                        type="button"
                        disabled={isSaving || needsNote}
                        onClick={() => onDecide('missing_docs', note)}
                        className="flex-1 bg-slate-700 hover:bg-slate-600 disabled:opacity-50 text-white font-semibold py-3 flex items-center justify-center gap-2 rounded-xl transition-colors border border-slate-600"
                    >
                        <FileImage className="w-5 h-5" /> Ask for document
                    </button>
                )}
                {decisions.includes('rejected') && (
                    <button
                        type="button"
                        disabled={isSaving || needsNote}
                        onClick={() => onDecide('rejected', note)}
                        className="flex-1 bg-red-600/80 hover:bg-red-600 disabled:opacity-50 text-white font-semibold py-3 flex items-center justify-center gap-2 rounded-xl transition-colors"
                    >
                        <Ban className="w-5 h-5" /> Reject
                    </button>
                )}
            </div>
            <p className="text-xs text-center text-slate-500 mt-3">The owner gets a notification in the app with your decision and note.</p>
        </div>
    )
}
