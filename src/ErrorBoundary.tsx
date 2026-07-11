import { Component, type ErrorInfo, type ReactNode } from 'react';

type ErrorBoundaryProps = {
  children: ReactNode;
};

type ErrorBoundaryState = {
  hasError: boolean;
};

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
  };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('Event Companion runtime error', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="fatal-screen">
          <p className="meta-label">Telegram Mini App</p>
          <h1>Что-то пошло не так</h1>
          <p>Перезагрузите приложение. Если ошибка повторится, откройте его позже.</p>
          <button type="button" onClick={() => window.location.reload()}>
            Перезагрузить
          </button>
        </main>
      );
    }

    return this.props.children;
  }
}
