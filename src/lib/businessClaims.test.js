import { describe, it, expect } from 'vitest';
import { claimErrorCode, claimErrorMessage, mapAdminClaims, allowedDecisions } from './businessClaims';

describe('claim error messages', () => {
    it('reads the code at the start of a database error', () => {
        expect(claimErrorCode({ message: 'ALREADY_CLAIMED: This business already has an owner' })).toBe('ALREADY_CLAIMED');
        expect(claimErrorCode('QUOTA_EXCEEDED: You have reached your tier limit of 1 locations')).toBe('QUOTA_EXCEEDED');
        expect(claimErrorCode({ message: 'permission denied for table business_claims' })).toBeNull();
        expect(claimErrorCode(null)).toBeNull();
    });

    it('answers in the claimant\'s language and falls back to a general line', () => {
        expect(claimErrorMessage({ message: 'ALREADY_OWNER: x' }, 'en')).toBe('You already own this business.');
        expect(claimErrorMessage({ message: 'ALREADY_OWNER: x' }, 'ar')).toBe('أنت مالك هذا النشاط بالفعل.');
        expect(claimErrorMessage({ message: 'something odd' }, 'en')).toMatch(/could not send/);
    });
});

describe('mapAdminClaims', () => {
    const claims = [
        { id: 'c1', business_id: 'b1', user_id: 'u1', status: 'pending', created_at: '2026-12-16T10:00:00Z', business_name: 'Bakery' },
        { id: 'c2', business_id: 'b1', user_id: 'u2', status: 'missing_docs', decision_note: 'Blurry photo', reviewed_by: 'a1', reviewed_at: '2026-12-16T11:00:00Z' },
        { id: 'c3', business_id: 'b2', user_id: 'u3', status: 'approved' },
        { id: 'c4', business_id: 'b1', user_id: 'u4', status: 'rejected' },
    ];
    const profiles = [
        { id: 'u1', full_name: 'Amal' },
        { id: 'u2', full_name: 'Salem' },
        { id: 'a1', full_name: 'Admin Huda' },
    ];
    const businesses = [{ id: 'b2', name: 'Cafe' }];

    it('counts other open claims on the same business', () => {
        const rows = mapAdminClaims(claims, profiles, businesses);
        expect(rows.find((r) => r.id === 'c1').otherOpenClaims).toBe(1);
        expect(rows.find((r) => r.id === 'c2').otherOpenClaims).toBe(1);
        expect(rows.find((r) => r.id === 'c4').otherOpenClaims).toBe(0);
    });

    it('carries the note, the reviewer and the business name', () => {
        const rows = mapAdminClaims(claims, profiles, businesses);
        const c2 = rows.find((r) => r.id === 'c2');
        expect(c2.note).toBe('Blurry photo');
        expect(c2.reviewer).toBe('Admin Huda');
        expect(rows.find((r) => r.id === 'c1').businessName).toBe('Bakery');
        expect(rows.find((r) => r.id === 'c3').businessName).toBe('Cafe');
        expect(rows.find((r) => r.id === 'c4').requester).toBe('Anonymous');
    });
});

describe('allowedDecisions', () => {
    it('lets the admin ask for a document only while the claim is under review', () => {
        expect(allowedDecisions('pending')).toEqual(['approved', 'missing_docs', 'rejected']);
        expect(allowedDecisions('missing_docs')).toEqual(['approved', 'rejected']);
        expect(allowedDecisions('approved')).toEqual([]);
        expect(allowedDecisions('expired')).toEqual([]);
    });
});
