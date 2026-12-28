import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Something went wrong.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Uncaught UI error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F5F5F7] text-[#0B0B0B] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-3xl shadow-rupal-lg p-8">
            <p className="text-xs font-semibold text-[#B3001B] mb-2">Application Error</p>
            <h1 className="font-display text-2xl font-bold tracking-tight mb-3">Unable to render this view</h1>
            <p className="text-sm text-zinc-600 mb-6 break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-[#0B0B0B] text-white shadow-rupal-dark hover:bg-[#B3001B] transition-colors cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
