import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button, Notice } from '../ui/index.ts';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  summary: string | null;
}

export class FirebaseErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, summary: null };

  static getDerivedStateFromError(error: Error): State {
    let summary = 'Something went wrong while communicating with the database.';
    try {
      const parsed = JSON.parse(error.message) as { operationType?: string; path?: string | null };
      if (parsed.operationType) {
        summary = `Database ${parsed.operationType} request failed${parsed.path ? ` (${parsed.path})` : ''}. Check sign-in status and permissions.`;
      }
    } catch {
      summary = error.message || summary;
    }
    return { hasError: true, summary };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Mobix ErrorBoundary:', error.message, info.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="min-h-screen mobix-site-canvas text-[#0C1E28] dark:text-[#F4F8FB] flex items-center justify-center p-6">
        <div className="max-w-lg w-full space-y-4">
          <Notice tone="error" title="Database error">
            {this.state.summary}
          </Notice>
          <Button
            variant="primary"
            onClick={() => this.setState({ hasError: false, summary: null })}
          >
            Try again
          </Button>
        </div>
      </div>
    );
  }
}
