import { Chat } from '@/components/chat';
import { isDemo } from '@/lib/model';

export const dynamic = 'force-dynamic';

export default function Page() {
  return <Chat isDemo={isDemo} />;
}
