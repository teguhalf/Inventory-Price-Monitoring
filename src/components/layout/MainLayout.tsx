import { Outlet } from 'react-router-dom';
import { TopBar } from './TopBar';
import { AssistantChat } from '../common/AssistantChat';

export function MainLayout() {
  return (
    <div className="min-h-screen w-full">
      <TopBar />
      <main className="mx-auto w-full max-w-7xl p-4 sm:p-6 lg:p-8">
        <Outlet />
      </main>
      <AssistantChat />
    </div>
  );
}
