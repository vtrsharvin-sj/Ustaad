import React from 'react';
import { ErrorCard } from '../design/components/ErrorCard';

interface Props {
  children: React.ReactNode;
  /** Short name of the section, shown in the card ("Tutor", "Lesson picker"). */
  label?: string;
  /** Replace the default card. */
  fallback?: (retry: () => void, error: Error) => React.ReactNode;
}
interface State { error: Error | null; attempt: number }

export { ErrorCard };
/** Catches render errors in one section so the rest of the app keeps working. Retry remounts the children. */
export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null, attempt: 0 };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error(`[ustaad] ${this.props.label ?? 'section'} crashed:`, error, info.componentStack);
  }

  private retry = (): void => {
    this.setState((s) => ({ error: null, attempt: s.attempt + 1 }));
  };

  render(): React.ReactNode {
    const { error, attempt } = this.state;
    if (error) {
      return this.props.fallback
        ? this.props.fallback(this.retry, error)
        : <ErrorCard title={`${this.props.label ?? 'This section'} had a problem`} message={error.message} onRetry={this.retry} />;
    }
    return <React.Fragment key={attempt}>{this.props.children}</React.Fragment>;
  }
}
