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
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed?.error) {
          friendly = `${parsed.operationType?.toUpperCase() || 'SYNC'} Error: ${parsed.error}`;
        }
      } catch {
        // Non-JSON error message
      }

      return (
        <div className="min-h-screen flex items-center justify-center bg-[#EFF3F8] dark:bg-[#0B1220] p-6">
          <div className="max-w-md w-full bg-white dark:bg-[#17212B] rounded-2xl p-6 shadow-sm border border-black/5 dark:border-white/10 text-center">
            <div className="w-12 h-12 rounded-full bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto mb-4 text-xl font-bold">
              !
            </div>
            <h2 className="text-lg font-semibold text-[#0B1220] dark:text-[#EEF4FC] mb-2">
              Something went wrong
            </h2>
            <p className="text-sm text-[#657A94] dark:text-[#7C92AD] mb-5 break-words">
              {friendly}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="w-full py-2.5 px-4 rounded-xl bg-[#3390EC] hover:brightness-110 text-white font-medium text-sm transition-colors cursor-pointer"
            >
              Reload MingleWaveChat
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
