export type ChatMessage = {
  user: string;
  text: string;
  host?: boolean;
  sys?: boolean;
};

export type HostEvent =
  | { t: 'hist'; msgs: ChatMessage[]; live: boolean }
  | { t: 'chat'; m: ChatMessage }
  | { t: 'count'; n: number }
  | { t: 'live' }
  | { t: 'end' };

export type ViewerEvent = { t: 'chat'; user: string; text: string } | { t: 'ping' };

export type ViewerStatus = 'connecting' | 'connected' | 'offline' | 'live';
