import React from 'react';

/**
 * Keeps a crash in one optional part of a screen (e.g. the login security card) from closing
 * the whole app: that part is just left out.
 */
export class SafeBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: unknown) {
    console.warn('SafeBoundary', e);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
