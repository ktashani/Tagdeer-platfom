import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { createQueryMock } from '@/test-utils/supabaseQueryMock';

const mockRpc = vi.fn();
let queryMock;

vi.mock('@/lib/supabaseClient', () => ({
    supabase: {
        rpc: (...args) => mockRpc(...args),
        from: (...args) => queryMock.from(...args),
    },
}));

vi.mock('@/context/TagdeerContext', () => ({
    useTagdeer: () => ({ user: { id: 'owner-1', role: 'merchant' } }),
}));

vi.mock('html5-qrcode', () => ({
    Html5QrcodeScanner: vi.fn().mockImplementation(() => ({
        render: vi.fn(),
        clear: vi.fn().mockResolvedValue(undefined),
    })),
    Html5QrcodeSupportedFormats: { QR_CODE: 0 },
}));

vi.mock('sonner', () => ({
    toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() },
}));

import ScannerModal from './ScannerModal';

const customer = {
    id: 'cust-1', full_name: 'Salma', avatar_url: null, gader_points: 1200, vip_tier: 'Silver', phone_verified: true,
};

function openManual() {
    render(<ScannerModal isOpen onClose={() => {}} businessId="biz-1" />);
    fireEvent.click(screen.getByText('Enter Code'));
}

describe('ScannerModal', () => {
    beforeEach(() => {
        mockRpc.mockReset();
        queryMock = createQueryMock({
            merchant_coupons: [{ id: 'camp-walk', offer_type: 'percentage', discount_value: 10, remaining_quantity: 4, distribution_rule: 'VIP_SCAN' }],
        });
    });

    it('mounts without crashing', () => {
        render(<ScannerModal isOpen onClose={() => {}} businessId="biz-1" />);
        expect(screen.getByText('Scan Gader Pass')).toBeInTheDocument();
    });

    it('scans a pass short code through scan_gader_pass and shows the customer card', async () => {
        mockRpc.mockResolvedValue({ data: { success: true, points_awarded: 15, customer }, error: null });
        openManual();

        fireEvent.change(screen.getByLabelText('Pass or coupon code'), { target: { value: 'k7m2qx' } });
        fireEvent.click(screen.getByText('Verify Code'));

        await waitFor(() => expect(screen.getByTestId('scanned-customer')).toBeInTheDocument());
        expect(mockRpc).toHaveBeenCalledWith('scan_gader_pass', { p_pass: 'K7M2QX', p_business_id: 'biz-1' });
        expect(screen.getByText('Salma')).toBeInTheDocument();
        expect(screen.getByText('+15 Gader awarded')).toBeInTheDocument();
        // award_scan_points is no longer called from the client
        expect(mockRpc).not.toHaveBeenCalledWith('award_scan_points', expect.anything());
    });

    it('explains when the visit is recorded without Gader', async () => {
        mockRpc.mockResolvedValue({ data: { success: true, points_awarded: 0, points_skipped_reason: 'same_business_7_days', customer }, error: null });
        openManual();
        fireEvent.change(screen.getByLabelText('Pass or coupon code'), { target: { value: 'K7M2QX' } });
        fireEvent.click(screen.getByText('Verify Code'));
        await waitFor(() => expect(screen.getByText(/last 7 days/)).toBeInTheDocument());
    });

    it('lists everything for this visit after one scan and gives a walk-in coupon from the list', async () => {
        let given = false;
        mockRpc.mockImplementation((fn) => {
            if (fn === 'scan_gader_pass') return Promise.resolve({ data: { success: true, points_awarded: 5, customer }, error: null });
            if (fn === 'counter_offers_for_visit') return Promise.resolve({ data: { success: true, offers: [
                { id: 'camp-walk', mechanic: 'coupon', action: 'give', offer_type: 'percentage', discount_value: 10, state: given ? 'done' : 'ready' },
                { id: 'gold', title: 'Gold 10%', mechanic: 'tier_perk', action: 'apply', offer_type: 'percentage', discount_value: 10, rules: {}, target_tier: 'GOLD_ONLY', state: 'blocked', reason_code: 'tier_not_met', reason: 'For Gold members and above.' },
            ] }, error: null });
            if (fn === 'grant_direct_coupon') { given = true; return Promise.resolve({ data: { success: true, user_name: 'Salma' }, error: null }); }
            return Promise.resolve({ data: null, error: null });
        });
        const onClose = vi.fn();
        render(<ScannerModal isOpen onClose={onClose} businessId="biz-1" />);
        fireEvent.click(screen.getByText('Enter Code'));
        fireEvent.change(screen.getByLabelText('Pass or coupon code'), { target: { value: 'K7M2QX' } });
        fireEvent.click(screen.getByText('Verify Code'));

        await waitFor(() => expect(screen.getByTestId('counter-offer-camp-walk')).toBeInTheDocument());
        expect(mockRpc).toHaveBeenCalledWith('counter_offers_for_visit', { p_business_id: 'biz-1', p_customer_id: 'cust-1' });
        expect(screen.getByTestId('counter-ready-count')).toHaveTextContent('1 ready');
        expect(screen.getByTestId('counter-reason-gold')).toHaveTextContent('For Gold members and above.');
        expect(screen.queryByTestId('counter-act-gold')).not.toBeInTheDocument();

        fireEvent.click(screen.getByTestId('counter-act-camp-walk'));
        await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('grant_direct_coupon', {
            p_campaign_id: 'camp-walk', p_target_user_id: 'cust-1', p_merchant_id: 'owner-1',
        }));
        // The list stays open and shows the coupon as done, so staff can go on to the next offer.
        await waitFor(() => expect(screen.getByTestId('counter-done-camp-walk')).toBeInTheDocument());
        expect(onClose).not.toHaveBeenCalled();
        fireEvent.click(screen.getByTestId('counter-finish'));
        expect(onClose).toHaveBeenCalled();
    });

    it('shows the server reason when the customer cannot get offers', async () => {
        mockRpc.mockImplementation((fn) => {
            if (fn === 'scan_gader_pass') return Promise.resolve({ data: { success: true, points_awarded: 5, customer: { ...customer, phone_verified: false } }, error: null });
            if (fn === 'counter_offers_for_visit') return Promise.resolve({ data: { success: false, error_code: 'not_verified', error: 'The customer needs a verified phone to receive offers.' }, error: null });
            return Promise.resolve({ data: null, error: null });
        });
        openManual();
        fireEvent.change(screen.getByLabelText('Pass or coupon code'), { target: { value: 'K7M2QX' } });
        fireEvent.click(screen.getByText('Verify Code'));
        await waitFor(() => expect(screen.getByTestId('counter-error')).toHaveTextContent('verified phone'));
        expect(screen.queryByText('Apply')).not.toBeInTheDocument();
    });

    it('redeems TAG- coupon serials', async () => {
        mockRpc.mockResolvedValue({ data: { success: true, coupon_details: { title: 'Coffee' } }, error: null });
        openManual();
        fireEvent.change(screen.getByLabelText('Pass or coupon code'), { target: { value: 'TAG-CAF-123456' } });
        fireEvent.click(screen.getByText('Verify Code'));
        await waitFor(() => expect(screen.getByText('Coupon redeemed.')).toBeInTheDocument());
        expect(mockRpc).toHaveBeenCalledWith('redeem_coupon', { p_serial_code: 'TAG-CAF-123456', p_merchant_id: 'biz-1' });
        expect(screen.queryByTestId('counter-list')).not.toBeInTheDocument();
    });

    it('shows stamp card progress from the scan as Migdar bars', async () => {
        mockRpc.mockResolvedValue({ data: { success: true, points_awarded: 5, customer, stamps: [
            { card_id: 'card-1', title: 'Coffee card', stamps_count: 3, stamps_required: 8, status: 'active', stamped_this_visit: true },
        ] }, error: null });
        openManual();
        fireEvent.change(screen.getByLabelText('Pass or coupon code'), { target: { value: 'K7M2QX' } });
        fireEvent.click(screen.getByText('Verify Code'));

        await waitFor(() => expect(screen.getByTestId('scan-stamps')).toHaveTextContent('3 / 8'));
        expect(screen.getByRole('progressbar', { name: /Coffee card/ })).toHaveAttribute('aria-valuenow', '3');
        expect(screen.getByText('+1 stamp for this visit.')).toBeInTheDocument();
    });

    it('applies a Buy X get Y counter offer only after the basket is confirmed', async () => {
        mockRpc.mockImplementation((fn) => {
            if (fn === 'scan_gader_pass') return Promise.resolve({ data: { success: true, points_awarded: 5, customer }, error: null });
            if (fn === 'counter_offers_for_visit') return Promise.resolve({ data: { success: true, offers: [
                { id: 'bxgy', title: 'Coffee deal', mechanic: 'buy_x_get_y', action: 'apply', rules: { buy_quantity: 2, buy_item: 'coffee', get_quantity: 1 }, offer_type: 'free_item', item_name: 'Coffee', state: 'ready' },
            ] }, error: null });
            if (fn === 'apply_walk_in_offer') return Promise.resolve({ data: { success: true, mechanic: 'buy_x_get_y' }, error: null });
            return Promise.resolve({ data: null, error: null });
        });
        openManual();
        fireEvent.change(screen.getByLabelText('Pass or coupon code'), { target: { value: 'K7M2QX' } });
        fireEvent.click(screen.getByText('Verify Code'));

        fireEvent.click(await screen.findByTestId('counter-act-bxgy'));
        expect(screen.getByTestId('basket-check')).toHaveTextContent('buys 2 × coffee');
        expect(mockRpc).not.toHaveBeenCalledWith('apply_walk_in_offer', expect.anything());

        fireEvent.click(screen.getByText('Basket confirmed, apply'));
        await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('apply_walk_in_offer', {
            p_program_id: 'bxgy', p_customer_id: 'cust-1', p_basket_confirmed: true,
        }));
    });

    it('shows a quiet-hours offer outside its hours without an Apply button, and labels a welcome offer', async () => {
        mockRpc.mockImplementation((fn) => {
            if (fn === 'scan_gader_pass') return Promise.resolve({ data: { success: true, points_awarded: 5, customer }, error: null });
            if (fn === 'counter_offers_for_visit') return Promise.resolve({ data: { success: true, offers: [
                { id: 'welcome', title: 'Welcome 20%', mechanic: 'promotion', action: 'apply', rules: { per_person_limit: 1, first_visit_only: true }, offer_type: 'percentage', discount_value: 20, state: 'ready' },
                { id: 'quiet', title: 'Afternoon 10%', mechanic: 'promotion', action: 'apply', rules: { per_person_limit: 1, hours: { from: 14, to: 17 } }, offer_type: 'percentage', discount_value: 10, state: 'blocked', reason_code: 'outside_hours', reason: 'Runs 14:00 to 17:00 Libya time.' },
            ] }, error: null });
            return Promise.resolve({ data: { success: true }, error: null });
        });
        openManual();
        fireEvent.change(screen.getByLabelText('Pass or coupon code'), { target: { value: 'K7M2QX' } });
        fireEvent.click(screen.getByText('Verify Code'));

        expect(await screen.findByTestId('counter-reason-quiet')).toHaveTextContent('Libya time');
        expect(screen.queryByTestId('counter-act-quiet')).not.toBeInTheDocument();
        expect(screen.getByTestId('counter-act-welcome')).toBeEnabled();
        expect(screen.getByTestId('counter-offer-welcome')).toHaveTextContent('First visit only');
    });

    it('asks for basket confirmation before redeeming a Buy X get Y coupon', async () => {
        mockRpc
            .mockResolvedValueOnce({ data: { success: false, error_code: 'basket_confirmation_required', error: 'Confirm the basket first: the customer buys 2 × coffee.' }, error: null })
            .mockResolvedValueOnce({ data: { success: true, coupon_details: { title: 'Coffee deal' } }, error: null });
        openManual();
        fireEvent.change(screen.getByLabelText('Pass or coupon code'), { target: { value: 'TAG-CAF-123456' } });
        fireEvent.click(screen.getByText('Verify Code'));

        await waitFor(() => expect(screen.getByTestId('basket-check')).toHaveTextContent('buys 2 × coffee'));
        fireEvent.click(screen.getByText('Basket confirmed, redeem'));
        await waitFor(() => expect(screen.getByText('Coupon redeemed.')).toBeInTheDocument());
        expect(mockRpc).toHaveBeenLastCalledWith('redeem_coupon', { p_serial_code: 'TAG-CAF-123456', p_merchant_id: 'biz-1', p_basket_confirmed: true });
    });

    it('refuses the old unsigned pass format', async () => {
        openManual();
        fireEvent.change(screen.getByLabelText('Pass or coupon code'), { target: { value: '1b4e28ba-2fa1-11d2-883f-0016d3cca427' } });
        fireEvent.click(screen.getByText('Verify Code'));
        await waitFor(() => expect(screen.getByText(/old Gader Pass/)).toBeInTheDocument());
        expect(mockRpc).not.toHaveBeenCalled();
    });

    it('shows server errors from the scan', async () => {
        mockRpc.mockResolvedValue({ data: { success: false, error: 'This Gader Pass was already used. Ask the customer to refresh it.' }, error: null });
        openManual();
        fireEvent.change(screen.getByLabelText('Pass or coupon code'), { target: { value: 'K7M2QX' } });
        fireEvent.click(screen.getByText('Verify Code'));
        await waitFor(() => expect(screen.getByText(/already used/)).toBeInTheDocument());
    });
    it('uses a public promotion code at the till without recording a customer', async () => {
        mockRpc.mockResolvedValue({ data: { success: true, program_id: 'pr1', title: 'Summer', offer_type: 'percentage', discount_value: 20, uses_left: 76 }, error: null });
        render(<ScannerModal isOpen onClose={() => {}} businessId="biz-1" />);
        fireEvent.click(screen.getByText('Promotion'));
        fireEvent.change(screen.getByLabelText('Promotion code'), { target: { value: 'summer 20' } });
        fireEvent.click(screen.getByText('Use code'));
        await waitFor(() => expect(screen.getByTestId('promo-done')).toBeInTheDocument());
        expect(mockRpc).toHaveBeenCalledWith('use_promotion_code', { p_business_id: 'biz-1', p_code: 'SUMMER20' });
        expect(screen.getByText('20% Off')).toBeInTheDocument();
        expect(screen.getByText('76 uses left on this promotion.')).toBeInTheDocument();
        expect(screen.queryByTestId('counter-list')).not.toBeInTheDocument();
    });

    it('shows why a promotion code cannot be used', async () => {
        mockRpc.mockResolvedValue({ data: { success: false, error_code: 'ended', error: 'This promotion has ended.' }, error: null });
        render(<ScannerModal isOpen onClose={() => {}} businessId="biz-1" />);
        fireEvent.click(screen.getByText('Promotion'));
        fireEvent.change(screen.getByLabelText('Promotion code'), { target: { value: 'OLD-CODE' } });
        fireEvent.click(screen.getByText('Use code'));
        await waitFor(() => expect(screen.getByText('This promotion has ended.')).toBeInTheDocument());
    });

    describe('scan-only coupons (C)', () => {
        it("lists the customer's coupons after a pass scan and uses one without a code", async () => {
            let used = false;
            mockRpc.mockImplementation((fn) => {
                if (fn === 'scan_gader_pass') return Promise.resolve({ data: { success: true, points_awarded: 5, customer }, error: null });
                if (fn === 'counter_offers_for_visit') return Promise.resolve({ data: { success: true, offers: [] }, error: null });
                if (fn === 'wallet_coupons_for_visit') return Promise.resolve({ data: { success: true, coupons: used ? [] : [
                    { id: 'uc-1', title: 'Coffee 20%', offer_type: 'percentage', discount_value: 20, mechanic: 'coupon', source: 'POOL' },
                ] }, error: null });
                if (fn === 'redeem_wallet_coupon') { used = true; return Promise.resolve({ data: { success: true, coupon_details: { title: 'Coffee 20%' } }, error: null }); }
                return Promise.resolve({ data: null, error: null });
            });
            openManual();
            fireEvent.change(screen.getByLabelText('Pass or coupon code'), { target: { value: 'K7M2QX' } });
            fireEvent.click(screen.getByText('Verify Code'));

            await waitFor(() => expect(screen.getByTestId('wallet-coupon-uc-1')).toBeInTheDocument());
            expect(mockRpc).toHaveBeenCalledWith('wallet_coupons_for_visit', { p_business_id: 'biz-1', p_customer_id: 'cust-1' });
            // The list never shows a written code.
            expect(screen.getByTestId('wallet-list')).not.toHaveTextContent('TAG-');

            fireEvent.click(screen.getByTestId('wallet-use-uc-1'));
            await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('redeem_wallet_coupon', {
                p_business_id: 'biz-1', p_customer_id: 'cust-1', p_coupon_id: 'uc-1',
            }));
            await waitFor(() => expect(screen.queryByTestId('wallet-coupon-uc-1')).not.toBeInTheDocument());
        });

        it('asks for basket confirmation before using a Buy X get Y coupon from the list', async () => {
            let calls = 0;
            mockRpc.mockImplementation((fn, args) => {
                if (fn === 'scan_gader_pass') return Promise.resolve({ data: { success: true, points_awarded: 0, customer }, error: null });
                if (fn === 'counter_offers_for_visit') return Promise.resolve({ data: { success: true, offers: [] }, error: null });
                if (fn === 'wallet_coupons_for_visit') return Promise.resolve({ data: { success: true, coupons: [
                    { id: 'uc-2', title: 'Coffee deal', offer_type: 'bogo', discount_value: 0, mechanic: 'bxgy', source: 'DIRECT' },
                ] }, error: null });
                if (fn === 'redeem_wallet_coupon') {
                    calls += 1;
                    if (!args.p_basket_confirmed) return Promise.resolve({ data: { success: false, error_code: 'basket_confirmation_required', error: 'Confirm the basket first: the customer buys 2 × coffee.' }, error: null });
                    return Promise.resolve({ data: { success: true }, error: null });
                }
                return Promise.resolve({ data: null, error: null });
            });
            openManual();
            fireEvent.change(screen.getByLabelText('Pass or coupon code'), { target: { value: 'K7M2QX' } });
            fireEvent.click(screen.getByText('Verify Code'));

            fireEvent.click(await screen.findByTestId('wallet-use-uc-2'));
            await waitFor(() => expect(screen.getByTestId('basket-check')).toHaveTextContent('buys 2 × coffee'));
            fireEvent.click(screen.getByText('Basket confirmed, apply'));
            await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('redeem_wallet_coupon', {
                p_business_id: 'biz-1', p_customer_id: 'cust-1', p_coupon_id: 'uc-2', p_basket_confirmed: true,
            }));
            expect(calls).toBe(2);
        });

        it('asks for the bill before using a gift voucher and shows the split', async () => {
            mockRpc.mockImplementation((fn, args) => {
                if (fn === 'scan_gader_pass') return Promise.resolve({ data: { success: true, points_awarded: 0, customer }, error: null });
                if (fn === 'counter_offers_for_visit') return Promise.resolve({ data: { success: true, offers: [] }, error: null });
                if (fn === 'wallet_coupons_for_visit') return Promise.resolve({ data: { success: true, coupons: [
                    { id: 'uc-g', title: 'Thank you', offer_type: 'fixed', discount_value: 50, mechanic: 'coupon', rules: { gift_voucher: true }, source: 'DIRECT' },
                ] }, error: null });
                if (fn === 'redeem_wallet_coupon') return Promise.resolve({ data: {
                    success: true, gift_voucher: true, value_used: args.p_bill_amount, value_unused: 50 - args.p_bill_amount,
                }, error: null });
                return Promise.resolve({ data: null, error: null });
            });
            openManual();
            fireEvent.change(screen.getByLabelText('Pass or coupon code'), { target: { value: 'K7M2QX' } });
            fireEvent.click(screen.getByText('Verify Code'));

            await waitFor(() => expect(screen.getByTestId('wallet-coupon-uc-g')).toHaveTextContent('50 LYD gift voucher'));
            fireEvent.click(screen.getByTestId('wallet-use-uc-g'));
            // No call yet: staff must enter the bill first.
            expect(mockRpc).not.toHaveBeenCalledWith('redeem_wallet_coupon', expect.anything());
            expect(screen.getByTestId('bill-check')).toHaveTextContent('No change or cash back');
            expect(screen.getByTestId('bill-confirm')).toBeDisabled();

            fireEvent.change(screen.getByTestId('bill-amount'), { target: { value: '35' } });
            expect(screen.getByTestId('bill-split')).toHaveTextContent('35 LYD off. Customer pays 0 LYD. 15 LYD of the voucher is lost.');
            fireEvent.click(screen.getByTestId('bill-confirm'));
            await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('redeem_wallet_coupon', {
                p_business_id: 'biz-1', p_customer_id: 'cust-1', p_coupon_id: 'uc-g', p_bill_amount: 35,
            }));
            await waitFor(() => expect(screen.queryByTestId('bill-check')).not.toBeInTheDocument());
        });

        it('shows no coupon list when the customer has none or it cannot load', async () => {
            mockRpc.mockImplementation((fn) => {
                if (fn === 'scan_gader_pass') return Promise.resolve({ data: { success: true, points_awarded: 5, customer }, error: null });
                if (fn === 'counter_offers_for_visit') return Promise.resolve({ data: { success: true, offers: [] }, error: null });
                if (fn === 'wallet_coupons_for_visit') return Promise.resolve({ data: null, error: { message: 'function does not exist' } });
                return Promise.resolve({ data: null, error: null });
            });
            openManual();
            fireEvent.change(screen.getByLabelText('Pass or coupon code'), { target: { value: 'K7M2QX' } });
            fireEvent.click(screen.getByText('Verify Code'));
            await waitFor(() => expect(screen.getByTestId('scanned-customer')).toBeInTheDocument());
            await waitFor(() => expect(mockRpc).toHaveBeenCalledWith('wallet_coupons_for_visit', expect.anything()));
            expect(screen.queryByTestId('wallet-list')).not.toBeInTheDocument();
        });
    });
});
