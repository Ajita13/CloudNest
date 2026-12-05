'use client';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="flex min-h-screen items-center justify-center bg-[#0B0B0E] p-6 font-sans text-white">
        <div className="w-full max-w-md rounded-[14px] border border-[#2A2A30] bg-[#101014] p-8 text-center shadow-2xl">
          <p className="text-xs font-bold uppercase tracking-widest text-[#E5142B]">
            500 &bull; Critical Error
          </p>
          <h1 className="mt-2 text-2xl font-bold text-white">Application recovery needed</h1>
          <p className="mt-2 text-sm text-[#888888]">
            {error.message || 'An unexpected application error occurred.'}
          </p>
          <button
            type="button"
            onClick={() => reset()}
            className="mt-6 inline-flex items-center justify-center rounded-[10px] bg-[#E5142B] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#C20F23]"
          >
            Reload CloudNest
          </button>
        </div>
      </body>
    </html>
  );
}
