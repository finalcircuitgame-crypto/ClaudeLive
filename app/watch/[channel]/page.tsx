import WatchView from '@/components/WatchView';
import { cleanName } from '@/lib/utils';

export default async function WatchPage({ params }: { params: Promise<{ channel: string }> }) {
  const { channel } = await params;
  return <WatchView channel={cleanName(decodeURIComponent(channel))} />;
}
