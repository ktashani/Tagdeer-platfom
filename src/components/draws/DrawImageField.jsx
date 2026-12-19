'use client';

import { useState } from 'react';
import { ImagePlus, Loader2, Trash2, Link2 } from 'lucide-react';
import { getPresignedUploadUrl } from '@/app/actions/storage';
import { drawImageFileProblem, resolveDrawImageUrl } from '@/lib/verifiedDraws';

/**
 * Optional draw banner image picker shared between Merchant and Admin portals.
 * Uploads straight to Cloudflare R2 (`draw_images/`) via presigned URL, or
 * accepts an optional `https://` image URL.
 */
export default function DrawImageField({ value, onChange, theme = 'dark' }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [previewFailed, setPreviewFailed] = useState(false);
    const [showUrlInput, setShowUrlInput] = useState(false);

    const previewUrl = resolveDrawImageUrl(value);
    const isDark = theme === 'dark';

    const handleFileChange = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;

        const problem = drawImageFileProblem(file);
        if (problem) {
            setError(
                problem === 'size'
                    ? 'Image must be 5 MB or smaller.'
                    : 'Choose a JPG, PNG, or WebP image (no SVG).'
            );
            return;
        }

        setError('');
        setBusy(true);
        try {
            const init = await getPresignedUploadUrl({
                folder: 'draw_images',
                filename: file.name,
                contentType: file.type || 'image/jpeg',
            });
            const put = await fetch(init.uploadUrl, {
                method: 'PUT',
                headers: { 'Content-Type': file.type || 'image/jpeg' },
                body: file,
            });
            if (!put.ok) throw new Error('upload failed');
            setPreviewFailed(false);
            onChange?.(`/api/storage/view?key=${encodeURIComponent(init.objectKey)}`);
        } catch {
            setError('Could not upload image. Try a smaller file or paste an https:// link.');
        } finally {
            setBusy(false);
        }
    };

    const labelCls = isDark ? 'text-slate-400' : 'text-slate-600';
    const boxCls = isDark
        ? 'bg-[#111318] border-slate-700 text-slate-200'
        : 'bg-slate-50 border-slate-200 text-slate-700';

    return (
        <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-medium ${labelCls}`}>
                    Draw Banner Image (Optional — 16:9 recommended, max 5 MB)
                </span>
                <button
                    type="button"
                    onClick={() => setShowUrlInput((s) => !s)}
                    className="text-[11px] font-semibold text-emerald-400 hover:underline inline-flex items-center gap-1"
                >
                    <Link2 className="w-3 h-3" aria-hidden="true" />
                    {showUrlInput ? 'Hide URL input' : 'Use image URL'}
                </button>
            </div>

            {previewUrl && !previewFailed ? (
                <div className="relative rounded-xl overflow-hidden border border-emerald-500/40 aspect-[16/9] max-h-48 w-full bg-slate-950">
                    <img
                        src={previewUrl}
                        alt="Draw banner preview"
                        onError={() => {
                            setPreviewFailed(true);
                            setError('Could not load this image URL. Check the link or upload the photo directly.');
                        }}
                        className="w-full h-full object-cover"
                    />
                    <button
                        type="button"
                        onClick={() => {
                            onChange?.('');
                            setPreviewFailed(false);
                            setError('');
                        }}
                        className="absolute top-2 right-2 px-2.5 py-1.5 rounded-lg bg-slate-950/80 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1 backdrop-blur-sm"
                    >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Remove
                    </button>
                </div>
            ) : (
                <label
                    className={`flex items-center justify-center gap-2.5 rounded-xl border border-dashed p-4 cursor-pointer transition-colors hover:border-emerald-500 ${boxCls}`}
                >
                    {busy ? (
                        <Loader2 className="w-5 h-5 animate-spin text-emerald-400" aria-hidden="true" />
                    ) : (
                        <ImagePlus className="w-5 h-5 text-emerald-400" aria-hidden="true" />
                    )}
                    <span className="text-xs font-semibold">
                        {busy ? 'Uploading image…' : 'Upload prize photo (JPG, PNG, WebP)'}
                    </span>
                    <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/heic"
                        className="sr-only"
                        disabled={busy}
                        onChange={handleFileChange}
                        aria-label="Draw banner image"
                    />
                </label>
            )}

            {showUrlInput && (
                <input
                    dir="ltr"
                    type="url"
                    value={value || ''}
                    onChange={(e) => {
                        setError('');
                        setPreviewFailed(false);
                        onChange?.(e.target.value);
                    }}
                    placeholder="https://example.com/prize-banner.jpg"
                    className={`w-full px-3 py-2 rounded-xl border text-xs ${boxCls}`}
                />
            )}

            {error && (
                <p className="text-xs text-rose-400" role="alert">
                    {error}
                </p>
            )}
        </div>
    );
}
