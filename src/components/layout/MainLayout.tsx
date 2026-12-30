import { Outlet } from 'react-router-dom';
import { TopBar } from './TopBar';
import { Header } from './Header';

export function MainLayout() {
  return (
    <div className="min-h-screen w-full">
      <TopBar />
      <Header />
      <main className="mx-auto w-full max-w-7xl p-4 sm:p-6 lg:p-8">
        <Outlet />
      </main>
    </div>
  );
}
