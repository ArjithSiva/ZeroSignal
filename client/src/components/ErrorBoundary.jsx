import { Component } from 'react';

/** Shows a reload screen instead of a blank page when rendering fails. */
export default class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-lg font-semibold">Something went wrong on this screen.</p>
        <button type="button" onClick={() => window.location.reload()} className="rounded-lg border border-primary px-4 py-2 text-primary">Reload</button>
      </div>
    );
  }
}
