'use client'

import { useEffect, useRef } from 'react'
import { useSearchParams } from 'next/navigation'
import { useTagdeer } from '@/context/TagdeerContext'
import {
    isOfferToken, saveOfferIntent, readOfferIntent, clearOfferIntent,
    offerResultMessage, offerResultIsGood,
} from '@/lib/planOffers'

/**
 * Saves a free-plan offer (PL-3) once the person is signed in.
 * The token comes from ?offer=<token> or from the one kept across the sign-in.
 * If they already own an approved business the free plan starts at once;
 * otherwise it starts when their claim is approved.
 */
export default function PlanOfferClaimer() {
    const { user, supabase, showToast, lang } = useTagdeer()
    const searchParams = useSearchParams()
    const done = useRef(false)

    const fromUrl = searchParams.get('offer')
    useEffect(() => {
        if (isOfferToken(fromUrl)) saveOfferIntent(fromUrl)
    }, [fromUrl])

    useEffect(() => {
        if (done.current || !user?.id || !supabase) return
        const token = isOfferToken(fromUrl) ? fromUrl : readOfferIntent()
        if (!token) return
        done.current = true

        ;(async () => {
            const { data, error } = await supabase.rpc('reserve_plan_offer', { p_token: token })
            if (error) {
                // Leave the token in place so the next page can try again.
                done.current = false
                console.error('[PlanOffer] reserve failed:', error)
                return
            }
            clearOfferIntent()
            const status = data?.status || 'not_found'
            showToast?.(offerResultMessage(status, lang === 'en' ? 'en' : 'ar'), offerResultIsGood(status) ? 'success' : 'info')
        })()
    }, [user?.id, supabase, fromUrl, showToast, lang])

    return null
}
