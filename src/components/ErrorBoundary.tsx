import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0B131E] text-slate-100 flex items-center justify-center p-5">
          <div className="w-full max-w-sm rounded-2xl bg-[#131E2E] border border-slate-700 p-6 text-center space-y-4 shadow-2xl">
            <h1 className="text-lg font-extrabold text-white">
              Wystąpił nieoczekiwany błąd widoku
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Twoje zapisane loty i archiwum są bezpieczne w pamięci przeglądarki. Odśwież
              aplikację, aby kontynuować.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[48px] rounded-xl bg-sky-500 hover:bg-sky-400 active:scale-[0.99] text-slate-950 font-extrabold text-sm transition"
            >
              Odśwież aplikację
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
