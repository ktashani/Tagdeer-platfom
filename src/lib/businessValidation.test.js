import { describe, it, expect } from 'vitest';
import { validateBusinessListingName } from './businessValidation';

describe('validateBusinessListingName (Businesses-Only Policy)', () => {
    it('blocks standalone real-person names without commercial entity terms', () => {
        expect(validateBusinessListingName('د. أحمد الفلاني', true)).toMatchObject({
            valid: false,
            code: 'person_not_allowed',
        });
        expect(validateBusinessListingName('الأستاذ محمد سالم', true)).toMatchObject({
            valid: false,
            code: 'person_not_allowed',
        });
        expect(validateBusinessListingName('Mr. Ali Mansour', false)).toMatchObject({
            valid: false,
            code: 'person_not_allowed',
        });
    });

    it('allows legitimate commercial entities even when containing founder titles', () => {
        expect(validateBusinessListingName('عيادة د. أحمد لطب الأسنان', true).valid).toBe(true);
        expect(validateBusinessListingName('مكتب المحامي النور للاستشارات', true).valid).toBe(true);
        expect(validateBusinessListingName('مصحة المسرة الطبية', true).valid).toBe(true);
        expect(validateBusinessListingName('Dr. Smile Dental Clinic', false).valid).toBe(true);
    });

    it('blocks URLs, raw phone numbers, and personal @handles', () => {
        expect(validateBusinessListingName('https://facebook.com/page', true).code).toBe('url_not_allowed');
        expect(validateBusinessListingName('@ahmed_tripoli', true).code).toBe('handle_not_allowed');
        expect(validateBusinessListingName('+218 91 234 5678', true).code).toBe('phone_not_allowed');
    });
});
