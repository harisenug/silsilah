import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Terjadi kesalahan pada aplikasi.',
    };
  }

  render() {
    if (this.state.hasError) {
      let displayDetail = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string; path?: string };
        if (parsed.error) {
          displayDetail = `${parsed.error}${parsed.path ? ` (${parsed.path})` : ''}`;
        }
      } catch {
        // Bukan JSON error
      }

      return (
        <div className="min-h-screen bg-[#f7f4ee] text-stone-900 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#fbf9f5] border border-stone-300 rounded-xl p-8 space-y-4">
            <p className="text-xs uppercase tracking-widest text-stone-500">
              Pemulihan Sistem
            </p>
            <h1 className="font-serif text-2xl font-semibold text-stone-900">
              Terjadi kendala saat memproses data
            </h1>
            <p className="text-sm text-stone-600 leading-relaxed break-words">
              {displayDetail}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-stone-50 text-sm font-medium cursor-pointer whitespace-nowrap"
            >
              Muat Ulang Aplikasi
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
