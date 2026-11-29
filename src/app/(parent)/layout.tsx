import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import Nav from '@/components/Nav';
import Clock from '@/components/Clock';
import { ThemeToggle } from '@/components/ThemeToggle';

export default async function ParentLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role !== 'parent') redirect('/home');
  return (
    <div className="flex min-h-screen">
      <Nav user={user} />
      <main className="flex-1 min-w-0 p-4 md:p-8 pb-28 md:pb-8 safe-bottom pr-28 md:pr-36">
        <div className="flex justify-end mb-4">
          <ThemeToggle />
        </div>
        <ErrorBoundary>{children}</ErrorBoundary>
      </main>
      {/*
        右上角时钟放入 fixed 容器，避免撑开主区域宽度（与儿童端布局对齐）。
        此前直接在 flex 容器里渲染，导致时钟盒子宽度随 main 变化、甚至占满整页。
      */}
      <div className="fixed top-4 right-4 z-50">
        <Clock />
      </div>
    </div>
  );
}
