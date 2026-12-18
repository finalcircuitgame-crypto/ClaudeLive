import HomeForms from '@/components/HomeForms';

export default function HomePage() {
  return (
    <main className="home">
      <h1>
        Claude<span>Live</span>
      </h1>
      <p className="sub">
        Peer-to-peer live streaming with chat. No accounts, no database, no server of your own.
      </p>
      <HomeForms />
    </main>
  );
}
