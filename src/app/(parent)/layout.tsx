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
      <main className="flex-1 min-w-0 p-4 pt-16 pb-28 md:px-8 md:pt-16 md:pb-8 safe-bottom">
        <ErrorBoundary>{children}</ErrorBoundary>
      </main>
      {/*
        右上角控件（主题切换 + 时钟）放在 absolute 容器里：
        - 不再给 main 常驻 pr-28，手机/平板正文能用满宽度；
        - absolute 随页面滚动，不会像 fixed 那样永久盖住内容。
      */}
      <div className="absolute top-3 right-3 z-40 flex items-center gap-2">
        <ThemeToggle />
        <Clock />
      </div>
    </div>
  );
}
