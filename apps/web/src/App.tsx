import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { FoundationPage } from '@/pages/foundation-page';
import { LoginPlaceholderPage } from '@/pages/login-placeholder-page';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<FoundationPage />} />
        <Route path="/login" element={<LoginPlaceholderPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
