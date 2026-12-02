import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/base.css';
import { Header } from './components/Header/Header';
createRoot(document.getElementById('root')!).render(<StrictMode><Header/><main className="preview-stage"><small>Phase 2.1 · Header preview</small><h1>Our next chapter.</h1><p>The application shell begins here. Navigation and the dashboard will be built after the header is approved.</p></main></StrictMode>);
