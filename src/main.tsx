import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import ProtectedRoute, { AuthProvider } from './components/ProtectedRoute';
import Landing from './pages/Landing';
import Paywall from './pages/Paywall';
import Pending from './pages/Pending';
import Feed from './pages/Feed';
import Reset from './pages/Reset';
import Footer from './components/Footer';
import './index.css';
const IdeaDetail = lazy(() => import('./pages/IdeaDetail'));
const Admin = lazy(() => import('./pages/Admin'));

createRoot(document.getElementById('root')!).render(
  <AuthProvider><BrowserRouter><Suspense fallback={<main role="status">Loading…</main>}><Routes>
    <Route path="/" element={<Landing />} />
    <Route path="/paywall" element={<ProtectedRoute need="paywall"><Paywall /></ProtectedRoute>} />
    <Route path="/pending" element={<ProtectedRoute need="pending"><Pending /></ProtectedRoute>} />
    <Route path="/feed" element={<ProtectedRoute need="pass"><Feed /></ProtectedRoute>} />
    <Route path="/idea/:slug" element={<ProtectedRoute need="pass"><IdeaDetail /></ProtectedRoute>} />
    <Route path="/admin" element={<ProtectedRoute need="admin"><Admin /></ProtectedRoute>} />
    <Route path="/reset" element={<Reset />} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes></Suspense><Footer /></BrowserRouter></AuthProvider>
);
