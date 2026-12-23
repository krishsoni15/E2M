import { FloatingChatWidget } from '@/components/FloatingChatWidget';

export default function HomePage() {
  return (
    <main className="relative h-[100dvh] w-screen overflow-hidden bg-white">
      <iframe
        src="/e2m-clone/index.html"
        title="E2M Solutions Website Mirror (Unofficial Prototype)"
        className="h-full w-full border-0"
      />
      <FloatingChatWidget />
    </main>
  );
}
