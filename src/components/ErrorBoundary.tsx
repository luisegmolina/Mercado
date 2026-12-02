import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error('[Mercado Cuba UI Error]', error.message);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <AlertTriangle size={24} />
            </div>
            <h1 className="font-display font-bold text-xl text-slate-950">
              Algo salió mal al cargar esta vista
            </h1>
            <p className="text-sm text-slate-600">
              Intenta recargar la página para recuperar la conexión con el catálogo.
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false });
                window.location.assign('/');
              }}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-sky-700 text-white text-sm font-semibold hover:bg-sky-800 transition-colors cursor-pointer"
            >
              <RotateCcw size={16} />
              <span>Volver al inicio</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
