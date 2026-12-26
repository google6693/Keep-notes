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
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('App error boundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-dvh items-center justify-center bg-[#202124] p-6 text-[#e8eaed]">
          <div className="w-full max-w-md rounded-3xl border border-[#5f6368]/40 bg-[#2d2e30] p-6 shadow-xl">
            <h1 className="font-display text-lg font-semibold">Something went wrong</h1>
            <p className="mt-2 text-sm leading-relaxed text-[#9aa0a6]">
              Keep Notes encountered an error. You can reload to restore your workspace.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 rounded-full bg-[#8ab4f8] px-5 py-2.5 text-sm font-medium text-[#202124] transition hover:opacity-90"
            >
              Reload app
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
