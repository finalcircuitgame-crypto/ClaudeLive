import HostView from '@/components/HostView';
import { cleanName } from '@/lib/utils';

export default async function LivePage({ params }: { params: Promise<{ channel: string }> }) {
  const { channel } = await params;
  return <HostView channel={cleanName(decodeURIComponent(channel))} />;
}
