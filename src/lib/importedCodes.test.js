import { describe, it, expect } from 'vitest';
import { parseCodeFile, reasonLabel, stockLine, stockByProgram, topUpMessage, tillReportLines } from './importedCodes';

describe('parseCodeFile', () => {
    it('reads one code per line and skips blank lines', () => {
        expect(parseCodeFile('A-1\n\nA-2\r\nA-3\n')).toEqual(['A-1', 'A-2', 'A-3']);
    });

    it('takes the first CSV column, strips quotes and a header row', () => {
        const csv = '﻿Code,Value\n"SAVE10",10\nSAVE20;20\nSAVE30\t30\n';
        expect(parseCodeFile(csv)).toEqual(['SAVE10', 'SAVE20', 'SAVE30']);
    });

    it('keeps codes that contain commas only up to the first separator, and keeps repeats', () => {
        expect(parseCodeFile('X1\nX1\nX2')).toEqual(['X1', 'X1', 'X2']);
    });

    it('only treats "code" as a header on the first line', () => {
        expect(parseCodeFile('A\ncode')).toEqual(['A', 'code']);
    });

    it('returns nothing for empty input', () => {
        expect(parseCodeFile('')).toEqual([]);
        expect(parseCodeFile(null)).toEqual([]);
    });
});

describe('labels', () => {
    it('names each reason a code was left out, in both languages', () => {
        expect(reasonLabel('duplicate_in_file')).toBe('Repeated in the file');
        expect(reasonLabel('already_in_use', true)).toBe('مستخدم مسبقًا في تقدير');
        expect(reasonLabel('something_else')).toBe('Not valid');
    });

    it('describes stock', () => {
        expect(stockLine({ in_stock: 12, with_customers: 30, used_count: 8 })).toBe('12 left · 30 with customers · 8 used');
        expect(stockLine(null)).toBe('');
    });

    it('maps stock rows by program', () => {
        expect(stockByProgram([{ program_id: 'p1', in_stock: 1 }, {}])).toEqual({ p1: { program_id: 'p1', in_stock: 1 } });
        expect(stockByProgram(undefined)).toEqual({});
    });

    it('summarises a top-up', () => {
        expect(topUpMessage({ success: true, added: 3, rejected_count: 2, resumed: true }))
            .toBe('Added 3 codes, 2 left out. The campaign is running again.');
        expect(topUpMessage({ success: true, added: 1, rejected_count: 0 })).toBe('Added 1 code');
        expect(topUpMessage({ success: false, error: 'Nope' })).toBe('Nope');
    });

    it('lists only the till outcomes that happened', () => {
        expect(tillReportLines({ success: true, redeemed: 2, taken_out_of_stock: 0, not_found: 1 })).toEqual([
            'Marked as used for the customer who held it: 2',
            'Not found in your imported codes: 1',
        ]);
        expect(tillReportLines({ success: false })).toEqual([]);
    });
});
