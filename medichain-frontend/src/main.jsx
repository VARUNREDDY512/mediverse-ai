import React       from 'react';
import ReactDOM    from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App         from './App.jsx';
import { useThemeStore } from './store/themeStore.js';
import '@/styles/globals.css';

// Apply theme class to <html> before first render to avoid flash
useThemeStore.getState().initTheme();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);
